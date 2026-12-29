-- Tables dérivées et vues de diffusion. Relançable : tout est recalculé.

-- Commune de rattachement d'une zone : celle qui en porte la plus grande surface.
-- Le flux GPU laisse zone_urba.insee vide, d'où ce calcul.
DROP TABLE IF EXISTS planif.zone_commune CASCADE;
CREATE TABLE planif.zone_commune AS
SELECT DISTINCT ON (z.gid) z.gid, c.insee
FROM planif.zone_urba z
JOIN ref.commune c ON ST_Intersects(c.geom, z.geom)
ORDER BY z.gid, ST_Area(ST_Intersection(c.geom, z.geom)) DESC;
ALTER TABLE planif.zone_commune ADD PRIMARY KEY (gid);

-- Part de chaque zone dans chaque parcelle. On ignore les contacts de moins de 0,5 m²,
-- qui viennent des écarts de numérisation entre le cadastre et le zonage.
TRUNCATE foncier.parcelle_zone;
INSERT INTO foncier.parcelle_zone (idu, zone_gid, surface_m2, part)
SELECT idu, gid, s, s / NULLIF(sp, 0)
FROM (
    SELECT p.idu, z.gid, ST_Area(p.geom) AS sp,
           ST_Area(ST_Intersection(p.geom, z.geom)) AS s
    FROM foncier.parcelle p
    JOIN planif.zone_urba z ON ST_Intersects(p.geom, z.geom)
) t
WHERE s >= 0.5;
CREATE INDEX IF NOT EXISTS parcelle_zone_idu_idx ON foncier.parcelle_zone (idu);
ANALYZE foncier.parcelle_zone;

-- Vues matérialisées en EPSG:3857 pour Martin : la reprojection est faite une fois.
DROP MATERIALIZED VIEW IF EXISTS diffusion.zone_urba CASCADE;
CREATE MATERIALIZED VIEW diffusion.zone_urba AS
SELECT z.gid, z.libelle, z.libelong, z.typezone, z.urlfic, zc.insee,
       round(ST_Area(z.geom))::integer AS surface_m2,
       ST_Transform(z.geom, 3857) AS geom
FROM planif.zone_urba z
LEFT JOIN planif.zone_commune zc USING (gid);
CREATE INDEX ON diffusion.zone_urba USING gist (geom);
CREATE UNIQUE INDEX ON diffusion.zone_urba (gid);

DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['prescription_surf', 'prescription_lin', 'prescription_pct'] LOOP
        EXECUTE format($f$
            DROP MATERIALIZED VIEW IF EXISTS diffusion.%1$I CASCADE;
            CREATE MATERIALIZED VIEW diffusion.%1$I AS
            SELECT p.gid, p.libelle, p.txt, p.typepsc, p.stypepsc, p.urlfic,
                   coalesce(c.libelle, 'Code absent du standard') AS libelle_cnig,
                   ST_Transform(p.geom, 3857) AS geom
            FROM planif.%1$I p
            LEFT JOIN ref.cnig_code c ON c.standard = '2024-2025-06' AND c.liste = 'typepsc'
                                     AND c.code = p.typepsc AND c.sous_code = p.stypepsc;
            CREATE INDEX ON diffusion.%1$I USING gist (geom);
            CREATE UNIQUE INDEX ON diffusion.%1$I (gid);
        $f$, t);
    END LOOP;
END $$;

DROP MATERIALIZED VIEW IF EXISTS diffusion.parcelle CASCADE;
CREATE MATERIALIZED VIEW diffusion.parcelle AS
SELECT idu::text AS idu, insee::text AS insee, section, numero, contenance, ST_Transform(geom, 3857) AS geom
FROM foncier.parcelle;
CREATE INDEX ON diffusion.parcelle USING gist (geom);
CREATE UNIQUE INDEX ON diffusion.parcelle (idu);

DROP MATERIALIZED VIEW IF EXISTS diffusion.servitude CASCADE;
CREATE MATERIALIZED VIEW diffusion.servitude AS
SELECT gid, geom_type, upper(suptype) AS categorie, nomsuplitt, typeass, ST_Transform(geom, 3857) AS geom
FROM planif.servitude;
CREATE INDEX ON diffusion.servitude USING gist (geom);

DROP MATERIALIZED VIEW IF EXISTS diffusion.commune CASCADE;
CREATE MATERIALIZED VIEW diffusion.commune AS
SELECT insee::text AS insee, nom, pilote, ST_Transform(geom, 3857) AS geom FROM ref.commune;
CREATE INDEX ON diffusion.commune USING gist (geom);

GRANT USAGE ON SCHEMA diffusion, ref TO urba_lecteur;
GRANT SELECT ON ALL TABLES IN SCHEMA diffusion TO urba_lecteur;
GRANT SELECT ON ref.source, ref.commune, ref.cnig_code TO urba_lecteur;

-- Vues simples en Lambert 93 pour l'API : les calculs de surface restent en mètres.
-- Le rôle urba_lecteur lit ces vues sans droit sur les tables sources.
CREATE OR REPLACE VIEW diffusion.prescription_l93 AS
SELECT gid, 's'::char(1) AS geom_type, libelle, txt, typepsc, stypepsc, urlfic, geom FROM planif.prescription_surf
UNION ALL
SELECT gid, 'l', libelle, txt, typepsc, stypepsc, urlfic, geom FROM planif.prescription_lin
UNION ALL
SELECT gid, 'p', libelle, txt, typepsc, stypepsc, urlfic, geom FROM planif.prescription_pct;

CREATE OR REPLACE VIEW diffusion.servitude_l93 AS
SELECT gid, geom_type, upper(suptype) AS categorie, nomsuplitt, typeass, idass, fichier, geom FROM planif.servitude;

-- La vue compare idu en text : sans cet index, chaque recherche d'une parcelle parcourt toute la table.
CREATE INDEX IF NOT EXISTS parcelle_idu_texte ON foncier.parcelle ((idu::text));
-- Les requêtes de l'API sont courtes : la compilation JIT coûtait plus que la requête (0,66 s pour 0,3 s).
ALTER ROLE urba_lecteur SET jit = off;

CREATE OR REPLACE VIEW diffusion.parcelle_l93 AS
SELECT idu::text AS idu, insee::text AS insee, prefixe, section, numero, contenance, maj, geom FROM foncier.parcelle;

CREATE OR REPLACE VIEW diffusion.parcelle_zone AS
SELECT pz.idu::text AS idu, pz.zone_gid, pz.surface_m2, pz.part, z.libelle, z.libelong, z.typezone, z.urlfic, z.nomfic
FROM foncier.parcelle_zone pz JOIN planif.zone_urba z ON z.gid = pz.zone_gid;

CREATE OR REPLACE VIEW diffusion.doc_urba AS
SELECT idurba, typedoc, datappro, etat, nomproc, nomreg, urlreg, nomplan, urlplan, urlpe, siteweb, gpu_timestamp
FROM planif.doc_urba;

GRANT SELECT ON ALL TABLES IN SCHEMA diffusion TO urba_lecteur;
