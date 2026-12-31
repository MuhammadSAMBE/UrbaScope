-- Mémoire du PLUi : zones changées entre deux versions quelconques, classées, puis parcelles touchées.
-- Mesure : libellé de zone différent, morceaux de plus de 50 m², bandes de moins de 2 m de large écartées.
-- Les bandes étroites et les petits morceaux viennent surtout du retracé des limites d'une version à l'autre.

-- Règle de hauteur et d'emprise d'un libellé : la ligne du plus long préfixe (UD3df prend la ligne UD3d).
CREATE OR REPLACE FUNCTION planif.regle_zone(lib text) RETURNS ref.hauteur_emprise
LANGUAGE sql STABLE AS $$
    SELECT r FROM ref.hauteur_emprise r WHERE lib LIKE r.libelle || '%' ORDER BY length(r.libelle) DESC LIMIT 1
$$;

DROP TABLE IF EXISTS planif.memoire_changement CASCADE;
CREATE TABLE planif.memoire_changement (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    avant      text NOT NULL,
    apres      text NOT NULL,
    gid_avant  bigint NOT NULL,
    gid_apres  bigint NOT NULL,
    lib_avant  text,
    lib_apres  text,
    type_avant text,
    type_apres text,
    nouveau    boolean,             -- le libellé d'arrivée n'existait pas à la date de départ
    classe     text,
    insee      char(5),
    surface_m2 double precision NOT NULL,
    geom       geometry(Polygon, 2154) NOT NULL
);

-- Toutes les paires de dates : on peut choisir deux versions quelconques sur la frise.
-- Un polygone identique (libellé et tracé) dans les deux versions ne peut pas porter de changement : on l'écarte avant
-- le croisement, ce qui rend les paires proches très rapides.
DO $$
DECLARE
    a text;
    b text;
BEGIN
    FOR a, b IN SELECT x.version, y.version FROM planif.memoire_version x
                JOIN planif.memoire_version y ON x.version < y.version ORDER BY 1, 2 LOOP
        INSERT INTO planif.memoire_changement (avant, apres, gid_avant, gid_apres, lib_avant, lib_apres, type_avant,
                                               type_apres, surface_m2, geom)
        WITH za AS (SELECT gid, libelle, typezone, geom, md5(coalesce(libelle, '') || ST_AsBinary(geom)) AS h
                    FROM planif.memoire_objet WHERE version = a AND geom_type = 'z'),
             zb AS (SELECT gid, libelle, typezone, geom, md5(coalesce(libelle, '') || ST_AsBinary(geom)) AS h
                    FROM planif.memoire_objet WHERE version = b AND geom_type = 'z'),
             da AS (SELECT * FROM za WHERE h NOT IN (SELECT h FROM zb)),
             db AS (SELECT * FROM zb WHERE h NOT IN (SELECT h FROM za)),
             m AS (SELECT da.gid AS ga, db.gid AS gb, da.libelle AS la, db.libelle AS lb, da.typezone AS ta,
                          db.typezone AS tb,
                          (ST_Dump(ST_CollectionExtract(ST_Intersection(da.geom, db.geom), 3))).geom AS g
                   FROM da JOIN db ON da.geom && db.geom AND ST_Intersects(da.geom, db.geom)
                                  AND da.libelle IS DISTINCT FROM db.libelle)
        SELECT a, b, ga, gb, la, lb, ta, tb, ST_Area(g), g
        FROM m
        WHERE ST_Area(g) > 50 AND NOT ST_IsEmpty(ST_Buffer(g, -1));
    END LOOP;
END $$;
CREATE INDEX ON planif.memoire_changement USING gist (geom);
CREATE INDEX ON planif.memoire_changement (avant, apres);

-- Commune : celle qui contient un point intérieur du morceau. Les zones du PLUi suivent les limites communales.
UPDATE planif.memoire_changement c SET insee = k.insee
FROM ref.commune_cadastre k
WHERE k.geom && c.geom AND ST_Intersects(k.geom, ST_PointOnSurface(c.geom));

UPDATE planif.memoire_changement c
SET nouveau = NOT EXISTS (SELECT 1 FROM planif.memoire_objet o
                          WHERE o.version = c.avant AND o.geom_type = 'z' AND o.libelle = c.lib_apres);

-- Classe de chaque morceau, de la plus forte à la plus faible.
-- Hauteur et emprise sont lues dans le règlement en vigueur : la comparaison porte sur les règles actuelles des deux zones.
UPDATE planif.memoire_changement c
SET classe = CASE
        WHEN c.type_apres IN ('A', 'N') AND c.type_avant NOT IN ('A', 'N') THEN 'vers_an'
        WHEN c.type_avant IN ('A', 'N', 'AUs') AND c.type_apres IN ('U', 'AUc') THEN 'ouverture'
        WHEN ra.hauteur_m IS NULL OR rb.hauteur_m IS NULL OR ra.emprise_pct IS NULL OR rb.emprise_pct IS NULL
            THEN CASE WHEN c.nouveau THEN 'nouveau_secteur' ELSE 'non_classe' END
        WHEN rb.hauteur_m >= ra.hauteur_m AND rb.emprise_pct >= ra.emprise_pct
         AND (rb.hauteur_m > ra.hauteur_m OR rb.emprise_pct > ra.emprise_pct) THEN 'hausse'
        WHEN rb.hauteur_m <= ra.hauteur_m AND rb.emprise_pct <= ra.emprise_pct
         AND (rb.hauteur_m < ra.hauteur_m OR rb.emprise_pct < ra.emprise_pct) THEN 'baisse'
        WHEN rb.hauteur_m = ra.hauteur_m AND rb.emprise_pct = ra.emprise_pct
            THEN CASE WHEN c.nouveau THEN 'nouveau_secteur' ELSE 'nom' END
        -- Hauteur et emprise vont en sens contraire : pas de sens unique.
        ELSE 'non_classe'
    END
FROM planif.memoire_changement x
LEFT JOIN LATERAL planif.regle_zone(x.lib_avant) ra ON true
LEFT JOIN LATERAL planif.regle_zone(x.lib_apres) rb ON true
WHERE x.id = c.id;

-- Dépôts écartés : versions dont le zonage est identique, polygone par polygone.
-- Le 07/11/2025, le premier dépôt porte déjà le zonage publié ensuite le 05/03/2026 ; le dernier reprend celui du 26/09/2025.
DROP TABLE IF EXISTS planif.memoire_depot_ecarte CASCADE;
CREATE TABLE planif.memoire_depot_ecarte AS
WITH h AS (
    SELECT 'v' AS sorte, version AS cle, md5(coalesce(libelle, '') || ST_AsBinary(geom)) AS h
    FROM planif.memoire_objet WHERE geom_type = 'z'
    UNION ALL
    SELECT 'e', gpu_id, md5(coalesce(libelle, '') || ST_AsBinary(geom)) FROM planif.memoire_ecarte_objet
),
n AS (SELECT sorte, cle, count(*) AS nb FROM h GROUP BY 1, 2),
commun AS (
    SELECT e.cle AS gpu_id, v.cle AS version, count(*) AS nb
    FROM h e JOIN h v ON v.h = e.h AND v.sorte = 'v' WHERE e.sorte = 'e' GROUP BY 1, 2
)
SELECT d.gpu_id, d.version, d.depot, ne.nb AS zones,
       array_remove(array_agg(c.version ORDER BY c.version)
                    FILTER (WHERE c.nb = ne.nb AND c.nb = nv.nb), NULL) AS zonage_identique_a
FROM (SELECT DISTINCT gpu_id, version, depot FROM planif.memoire_ecarte_objet) d
JOIN n ne ON ne.sorte = 'e' AND ne.cle = d.gpu_id
LEFT JOIN commun c ON c.gpu_id = d.gpu_id
LEFT JOIN n nv ON nv.sorte = 'v' AND nv.cle = c.version
GROUP BY d.gpu_id, d.version, d.depot, ne.nb;

-- Part de chaque parcelle couverte par les morceaux changés, pour chaque paire de dates.
-- Le cadastre est celui d'aujourd'hui : une parcelle divisée depuis 2020 compte sous ses numéros actuels.
DROP TABLE IF EXISTS planif.memoire_parcelle CASCADE;
CREATE TABLE planif.memoire_parcelle AS
WITH x AS (
    SELECT c.avant, c.apres, p.idu, p.insee, c.classe, ST_Area(p.geom) AS surface,
           ST_Area(ST_Intersection(p.geom, c.geom)) AS commun
    FROM planif.memoire_changement c
    JOIN foncier.parcelle p ON p.geom && c.geom AND ST_Intersects(p.geom, c.geom)
)
SELECT avant, apres, idu, insee, sum(commun) / max(surface) AS part,
       -- Classe dominante sur la parcelle : celle du plus grand morceau.
       (array_agg(classe ORDER BY commun DESC))[1] AS classe
FROM x
GROUP BY avant, apres, idu, insee
HAVING sum(commun) > 0;
CREATE INDEX ON planif.memoire_parcelle (avant, apres);
CREATE INDEX ON planif.memoire_parcelle (idu);

-- Histoire de zonage des parcelles touchées au moins une fois, version par version.
DROP TABLE IF EXISTS foncier.parcelle_memoire CASCADE;
CREATE TABLE foncier.parcelle_memoire AS
WITH p AS (SELECT f.idu, f.geom, ST_Area(f.geom) AS surface FROM foncier.parcelle f
           WHERE f.idu IN (SELECT idu FROM planif.memoire_parcelle WHERE part >= 0.005)),
z AS (
    SELECT p.idu, o.version, o.libelle, o.typezone, sum(ST_Area(ST_Intersection(p.geom, o.geom))) / max(p.surface) AS part
    FROM p JOIN planif.memoire_objet o ON o.geom_type = 'z' AND o.geom && p.geom AND ST_Intersects(o.geom, p.geom)
    GROUP BY p.idu, o.version, o.libelle, o.typezone
)
SELECT idu, version,
       string_agg(libelle || ' ' || round(part * 100)::text || ' %', ', ' ORDER BY part DESC) AS zones,
       string_agg(DISTINCT typezone, ', ') AS types
FROM z WHERE part >= 0.005
GROUP BY idu, version;
CREATE INDEX ON foncier.parcelle_memoire (idu);

-- Vues publiques. Mêmes formes pour l'API et pour les fichiers de la démo.
-- Morceaux changés d'une paire, en GeoJSON. Une paire pèse au plus 150 ko : un fichier par paire suffit,
-- alors que des tuiles réunissant les 85 paires dépassent 1 Mo aux petits zooms.
-- Simplification à 1 m : sous l'écart de calage entre PLUi et cadastre.
DROP MATERIALIZED VIEW IF EXISTS diffusion.memoire_changement CASCADE;
CREATE OR REPLACE VIEW diffusion.memoire_changement AS
SELECT id, avant, apres, lib_avant, lib_apres, type_avant, type_apres, classe, nouveau, insee::text AS insee,
       round(surface_m2)::int AS surface_m2,
       ST_AsGeoJSON(ST_Transform(ST_SimplifyPreserveTopology(geom, 1), 4326), 6)::json AS geometrie
FROM planif.memoire_changement;

-- Une ligne par version. Une procédure sans dépôt propre est rattachée au dépôt suivant, qui porte son effet.
CREATE OR REPLACE VIEW diffusion.memoire_version AS
WITH v AS (SELECT m.*, lag(version) OVER (ORDER BY version) AS precedente FROM planif.memoire_version m),
p AS (
    SELECT (SELECT min(v.version) FROM planif.memoire_version v WHERE v.version >= p.version) AS rattachee, p.*
    FROM planif.memoire_procedure p
)
SELECT v.version, to_date(v.version, 'YYYYMMDD') AS date_version, v.depot, v.depots, v.date_fichiers,
       v.nb_zones, v.nb_prescriptions, v.precedente,
       (SELECT round((sum(c.surface_m2) / 1e4)::numeric, 1)::float FROM planif.memoire_changement c
        WHERE c.avant = v.precedente AND c.apres = v.version) AS surface_ha_precedente,
       (SELECT count(*) FROM planif.memoire_parcelle x
        WHERE x.avant = v.precedente AND x.apres = v.version AND x.part > 0.05)::int AS parcelles_precedente,
       (SELECT json_agg(json_build_object('procedure', p.procedure, 'date', to_date(p.version, 'YYYYMMDD'), 'page', p.page,
                                          'reglement_graphique', p.reglement_graphique, 'depot_propre', p.version = v.version)
                        ORDER BY p.version, p.page)
        FROM p WHERE p.rattachee = v.version) AS procedures,
       (SELECT json_agg(json_build_object('gpu_id', e.gpu_id, 'depot', e.depot, 'zonage_identique_a', e.zonage_identique_a))
        FROM planif.memoire_depot_ecarte e WHERE e.version = v.version) AS depots_ecartes
FROM v;

-- Bilan d'une paire de dates : par classe et par commune. Une parcelle compte si plus de 5 % de sa surface change.
CREATE OR REPLACE VIEW diffusion.memoire_paire_classe AS
SELECT c.avant, c.apres, c.classe, round((sum(c.surface_m2) / 1e4)::numeric, 1)::float AS surface_ha, count(*)::int AS morceaux,
       (SELECT count(*) FROM planif.memoire_parcelle x
        WHERE x.avant = c.avant AND x.apres = c.apres AND x.classe = c.classe AND x.part > 0.05)::int AS parcelles
FROM planif.memoire_changement c
GROUP BY c.avant, c.apres, c.classe;

CREATE OR REPLACE VIEW diffusion.memoire_paire_commune AS
SELECT c.avant, c.apres, c.insee::text AS insee, k.nom, round((sum(c.surface_m2) / 1e4)::numeric, 1)::float AS surface_ha,
       (SELECT count(*) FROM planif.memoire_parcelle x
        WHERE x.avant = c.avant AND x.apres = c.apres AND x.insee = c.insee AND x.part > 0.05)::int AS parcelles
FROM planif.memoire_changement c JOIN ref.commune k ON k.insee = c.insee
GROUP BY c.avant, c.apres, c.insee, k.nom;

-- Règle de hauteur et d'emprise de chaque libellé rencontré dans les 14 versions.
-- Vue matérialisée : la fonction de recherche lit ref.hauteur_emprise, que le rôle de lecture ne voit pas.
DROP VIEW IF EXISTS diffusion.memoire_regle;
DROP MATERIALIZED VIEW IF EXISTS diffusion.memoire_regle;
CREATE MATERIALIZED VIEW diffusion.memoire_regle AS
SELECT l.libelle, r.libelle AS ligne, r.reglement,
       CASE WHEN r.hauteur_m < 'Infinity' THEN r.hauteur_m::float END AS hauteur_m,
       coalesce(r.hauteur_m = 'Infinity', false) AS hauteur_libre, r.page_hauteur,
       CASE WHEN r.emprise_pct < 'Infinity' THEN r.emprise_pct::float END AS emprise_pct,
       coalesce(r.emprise_pct = 'Infinity', false) AS emprise_libre, r.page_emprise, r.note
FROM (SELECT DISTINCT libelle FROM planif.memoire_objet WHERE geom_type = 'z') l
LEFT JOIN LATERAL planif.regle_zone(l.libelle) r ON true;

CREATE OR REPLACE VIEW diffusion.parcelle_memoire AS
SELECT idu::text AS idu, version, zones, types FROM foncier.parcelle_memoire;

CREATE OR REPLACE VIEW diffusion.memoire_parcelle AS
SELECT avant, apres, idu::text AS idu, insee::text AS insee, part::float AS part, classe FROM planif.memoire_parcelle;

GRANT SELECT ON diffusion.memoire_changement, diffusion.memoire_version, diffusion.memoire_paire_classe,
    diffusion.memoire_paire_commune, diffusion.memoire_regle, diffusion.parcelle_memoire, diffusion.memoire_parcelle
    TO urba_lecteur;
