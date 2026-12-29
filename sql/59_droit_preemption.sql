-- Bloc C : périmètres de préemption numérisés depuis l'atlas 5B, et situation de chaque parcelle.
-- Seules les planches calées comptent. Ailleurs, la situation reste « à vérifier ».

-- Périmètres : union des tracés des planches calées, découpée sur les communes concernées.
-- Les ZAD de moins de 5 000 m² sont des cartouches de nom de commune, pas des zones (docs/methodes.md).
DROP TABLE IF EXISTS foncier.preemption_perimetre CASCADE;
CREATE TABLE foncier.preemption_perimetre AS
WITH metropole AS (SELECT ST_Union(geom) AS geom FROM ref.commune),
u AS (
    SELECT t.type, ST_Union(t.geom) AS geom
    FROM foncier.preemption_trace t JOIN foncier.preemption_planche p USING (planche)
    WHERE p.statut = 'calée'
    GROUP BY t.type
),
-- DPUR et ZAD : seulement dans les communes que la notice 5A cite pour ce type (débords de bord de planche).
zone AS (
    SELECT 'dpu' AS type, geom FROM metropole
    UNION ALL
    SELECT lower(d.type), ST_Union(c.geom) FROM foncier.preemption_deliberation d JOIN ref.commune c USING (insee)
    WHERE d.type IN ('DPUR', 'ZAD') GROUP BY d.type
),
d AS (SELECT u.type, (ST_Dump(ST_Intersection(u.geom, z.geom))).geom AS geom FROM u JOIN zone z USING (type))
SELECT type, ST_Multi(ST_Union(geom))::geometry(MultiPolygon, 2154) AS geom
FROM d
WHERE GeometryType(geom) = 'POLYGON' AND (type <> 'zad' OR ST_Area(geom) >= 5000)
GROUP BY type;

-- Morceaux de 256 sommets au plus, pour que l'index spatial filtre vraiment.
DROP TABLE IF EXISTS foncier.preemption_decoupe CASCADE;
CREATE TABLE foncier.preemption_decoupe AS
SELECT type, ST_Subdivide(geom, 256) AS geom FROM foncier.preemption_perimetre
UNION ALL
SELECT 'couverture', ST_Subdivide(ST_Union(geom), 256) FROM foncier.preemption_planche WHERE statut = 'calée';
CREATE INDEX ON foncier.preemption_decoupe USING gist (geom);
ANALYZE foncier.preemption_decoupe;

-- Situation d'une parcelle pour chaque type :
-- « oui » si le cœur de la parcelle (retrait de 2 m) est dans le périmètre ;
-- « non » si la parcelle est à plus de 2,5 m du périmètre, au-delà de l'écart maximal mesuré (2,51 m) ;
-- « à vérifier » entre les deux, ou si la parcelle sort des planches calées.
DROP TABLE IF EXISTS foncier.parcelle_preemption CASCADE;
CREATE TABLE foncier.parcelle_preemption AS
WITH p AS (
    SELECT idu, insee, geom,
           CASE WHEN ST_Area(ST_Buffer(geom, -2)) < 1 THEN ST_PointOnSurface(geom) ELSE ST_Buffer(geom, -2) END AS coeur
    FROM foncier.parcelle
),
cv AS (
    SELECT p.idu, coalesce(sum(ST_Area(ST_Intersection(p.geom, d.geom))), 0) / NULLIF(ST_Area(p.geom), 0) AS part
    FROM p LEFT JOIN foncier.preemption_decoupe d ON d.type = 'couverture' AND ST_Intersects(d.geom, p.geom)
    GROUP BY p.idu, p.geom
),
t AS (SELECT unnest(ARRAY['dpu', 'dpur', 'zad']) AS type),
s AS (
    SELECT p.idu, t.type,
           EXISTS (SELECT 1 FROM foncier.preemption_decoupe d
                   WHERE d.type = t.type AND ST_DWithin(d.geom, p.geom, 2.5)) AS proche,
           -- Cœur de moins de 1 m² (parcelle étroite) : réduit à un point, qui compte s'il est dans le périmètre.
           CASE WHEN GeometryType(p.coeur) = 'POINT'
                THEN EXISTS (SELECT 1 FROM foncier.preemption_decoupe d WHERE d.type = t.type AND ST_Intersects(d.geom, p.coeur))
                ELSE ST_Area(p.coeur) - (SELECT coalesce(sum(ST_Area(ST_Intersection(p.coeur, d.geom))), 0)
                                         FROM foncier.preemption_decoupe d
                                         WHERE d.type = t.type AND ST_Intersects(d.geom, p.coeur)) < 1 END AS coeur_dedans,
           (SELECT coalesce(sum(ST_Area(ST_Intersection(p.geom, d.geom))), 0) FROM foncier.preemption_decoupe d
            WHERE d.type = t.type AND ST_Intersects(d.geom, p.geom)) / NULLIF(ST_Area(p.geom), 0) AS part
    FROM p CROSS JOIN t
)
SELECT s.idu, s.type,
       CASE WHEN cv.part < 0.99 THEN 'à vérifier'
            WHEN NOT s.proche THEN 'non'
            WHEN s.coeur_dedans THEN 'oui'
            ELSE 'à vérifier' END AS statut,
       round(s.part::numeric, 4)::float AS part,
       round(cv.part::numeric, 4)::float AS couverture
FROM s JOIN cv USING (idu);

-- DPU simple : la notice 5A (page 3) le pose sur les zones U et AU de toutes les communes.
-- Le pointillé de l'atlas est trop fragmenté pour juger une parcelle : il ne sert que hors des zones U et AU
-- (périmètres de captage) et comme contrôle (vue preemption_controle_dpu).
UPDATE foncier.parcelle_preemption SET type = 'dpu_atlas' WHERE type = 'dpu';
ALTER TABLE foncier.parcelle_preemption ADD COLUMN methode text NOT NULL DEFAULT 'atlas';
INSERT INTO foncier.parcelle_preemption (idu, type, statut, part, couverture, methode)
SELECT a.idu, 'dpu',
       CASE WHEN ua.part_ua >= 0.95 THEN 'oui'
            WHEN coalesce(ua.part_ua, 0) <= 0.05 THEN a.statut
            ELSE 'à vérifier' END,
       round(coalesce(ua.part_ua, 0)::numeric, 4)::float, a.couverture,
       CASE WHEN coalesce(ua.part_ua, 0) <= 0.05 THEN 'atlas' ELSE 'zonage' END
FROM foncier.parcelle_preemption a
LEFT JOIN (SELECT pz.idu, sum(pz.part) AS part_ua
           FROM foncier.parcelle_zone pz JOIN planif.zone_urba z ON z.gid = pz.zone_gid
           WHERE z.typezone IN ('U', 'AUc', 'AUs') GROUP BY pz.idu) ua ON ua.idu = a.idu
WHERE a.type = 'dpu_atlas';
ALTER TABLE foncier.parcelle_preemption ADD PRIMARY KEY (idu, type);

-- Contrôle : pointillé du DPU de l'atlas comparé aux zones U et AU du PLUi en vigueur, sur les planches calées.
CREATE OR REPLACE VIEW foncier.preemption_controle_dpu AS
WITH ua AS (
    SELECT pz.idu, sum(pz.part) FILTER (WHERE z.typezone IN ('U', 'AUc', 'AUs')) AS part_ua
    FROM foncier.parcelle_zone pz JOIN planif.zone_urba z ON z.gid = pz.zone_gid
    GROUP BY pz.idu
)
SELECT left(pp.idu, 5) AS insee,
       count(*) FILTER (WHERE ua.part_ua >= 0.95) AS parcelles_ua,
       count(*) FILTER (WHERE ua.part_ua >= 0.95 AND (d.statut = 'oui' OR r.statut = 'oui')) AS ua_avec_dpu,
       count(*) FILTER (WHERE coalesce(ua.part_ua, 0) <= 0.05) AS parcelles_hors_ua,
       count(*) FILTER (WHERE coalesce(ua.part_ua, 0) <= 0.05 AND (d.statut = 'oui' OR r.statut = 'oui')) AS hors_ua_avec_dpu
FROM foncier.parcelle_preemption pp
JOIN foncier.parcelle_preemption d ON d.idu = pp.idu AND d.type = 'dpu_atlas'
JOIN foncier.parcelle_preemption r ON r.idu = pp.idu AND r.type = 'dpur'
LEFT JOIN ua ON ua.idu = pp.idu
WHERE pp.type = 'dpu_atlas' AND pp.couverture >= 0.99
GROUP BY 1;

-- Diffusion : situation de la parcelle, planches de l'atlas qui la couvrent, délibérations de la commune.
CREATE OR REPLACE VIEW diffusion.parcelle_preemption AS
SELECT idu::text AS idu, type, statut, part, couverture, methode FROM foncier.parcelle_preemption;

CREATE OR REPLACE VIEW diffusion.preemption_planche AS
SELECT planche, page, statut, motif, carreaux_mesures, erreur_mediane_m, erreur_p90_m, erreur_max_m, geom
FROM foncier.preemption_planche;

CREATE OR REPLACE VIEW diffusion.preemption_deliberation AS
SELECT type, insee::text AS insee, secteur, dates, page FROM foncier.preemption_deliberation;

DROP MATERIALIZED VIEW IF EXISTS diffusion.preemption_tuile;
CREATE MATERIALIZED VIEW diffusion.preemption_tuile AS
SELECT type, ST_Transform(geom, 3857) AS geom FROM foncier.preemption_perimetre;
CREATE INDEX ON diffusion.preemption_tuile USING gist (geom);

GRANT SELECT ON diffusion.parcelle_preemption, diffusion.preemption_planche, diffusion.preemption_deliberation,
                diffusion.preemption_tuile TO urba_lecteur;

-- État de la numérisation par commune : part de la commune sur des planches calées.
DROP TABLE IF EXISTS foncier.preemption_commune CASCADE;
CREATE TABLE foncier.preemption_commune AS
SELECT c.insee,
       round((coalesce((SELECT sum(ST_Area(ST_Intersection(c.geom, d.geom))) FROM foncier.preemption_decoupe d
                        WHERE d.type = 'couverture' AND ST_Intersects(d.geom, c.geom)), 0) / ST_Area(c.geom))::numeric, 4)::float AS part_calee,
       (SELECT count(*) FROM foncier.preemption_planche p WHERE p.statut = 'calée' AND ST_Intersects(p.geom, c.geom)) AS planches_calees,
       (SELECT count(*) FROM foncier.preemption_planche p WHERE p.statut = 'non calée' AND ST_Intersects(p.geom, c.geom)) AS planches_non_calees
FROM ref.commune c;
ALTER TABLE foncier.preemption_commune ADD PRIMARY KEY (insee);
CREATE OR REPLACE VIEW diffusion.preemption_commune AS SELECT insee::text AS insee, part_calee, planches_calees, planches_non_calees
FROM foncier.preemption_commune;
GRANT SELECT ON diffusion.preemption_commune TO urba_lecteur;
