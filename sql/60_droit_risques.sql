-- Bloc D : risques et taxe d'aménagement de chaque parcelle, précalculés.

-- Argiles : les polygones couvrent parfois tout un massif. On les découpe pour l'index spatial.
DROP TABLE IF EXISTS planif.argile_decoupe CASCADE;
CREATE TABLE planif.argile_decoupe AS SELECT classe, ST_Subdivide(geom, 256) AS geom FROM planif.argile;
CREATE INDEX ON planif.argile_decoupe USING gist (geom);
ANALYZE planif.argile_decoupe;

DROP TABLE IF EXISTS foncier.parcelle_argile CASCADE;
CREATE TABLE foncier.parcelle_argile AS
SELECT p.idu, a.classe,
       round((sum(ST_Area(ST_Intersection(p.geom, a.geom))) / NULLIF(ST_Area(p.geom), 0))::numeric, 4)::float AS part
FROM foncier.parcelle p JOIN planif.argile_decoupe a ON ST_Intersects(p.geom, a.geom)
GROUP BY p.idu, a.classe, p.geom
HAVING sum(ST_Area(ST_Intersection(p.geom, a.geom))) >= 1;
ALTER TABLE foncier.parcelle_argile ADD PRIMARY KEY (idu, classe);

DROP TABLE IF EXISTS foncier.parcelle_sis CASCADE;
CREATE TABLE foncier.parcelle_sis AS
SELECT p.idu, s.id_inventaire, s.nom,
       round((ST_Area(ST_Intersection(p.geom, s.geom)) / NULLIF(ST_Area(p.geom), 0))::numeric, 4)::float AS part
FROM foncier.parcelle p JOIN planif.sis s ON ST_Intersects(p.geom, s.geom)
WHERE ST_Area(ST_Intersection(p.geom, s.geom)) >= 1;

DROP TABLE IF EXISTS foncier.parcelle_pprt CASCADE;
CREATE TABLE foncier.parcelle_pprt AS
SELECT p.idu, z.gid,
       round((ST_Area(ST_Intersection(p.geom, z.geom)) / NULLIF(ST_Area(p.geom), 0))::numeric, 4)::float AS part
FROM foncier.parcelle p JOIN planif.pprt_zone z ON ST_Intersects(p.geom, z.geom)
WHERE ST_Area(ST_Intersection(p.geom, z.geom)) >= 1;

-- Taux de l'année en cours : celui de la parcelle, sinon de sa section, sinon de la commune.
-- Pour chaque niveau, la délibération la plus récente déjà entrée en vigueur.
CREATE OR REPLACE VIEW foncier.ta_courant AS
SELECT DISTINCT ON (siren, insee, coalesce(idu, ''), coalesce(section, ''))
       siren, zone_application, insee, idu, section, date_effet, taux, def_prov
FROM foncier.ta_taux
WHERE date_effet <= current_date AND (date_fin IS NULL OR date_fin >= current_date)
ORDER BY siren, insee, coalesce(idu, ''), coalesce(section, ''), date_effet DESC;

DROP TABLE IF EXISTS foncier.parcelle_ta CASCADE;
CREATE TABLE foncier.parcelle_ta AS
SELECT p.idu, coalesce(tp.taux, ts.taux, tc.taux) AS taux_communal,
       CASE WHEN tp.taux IS NOT NULL THEN 'parcelle' WHEN ts.taux IS NOT NULL THEN 'section'
            WHEN tc.taux IS NOT NULL THEN 'commune' END AS origine,
       coalesce(tp.date_effet, ts.date_effet, tc.date_effet) AS date_effet,
       d.taux AS taux_departemental, d.date_effet AS date_effet_departement
FROM foncier.parcelle p
LEFT JOIN foncier.ta_courant tp ON tp.siren = '200040715' AND tp.idu = p.idu
LEFT JOIN foncier.ta_courant ts ON ts.siren = '200040715' AND ts.idu IS NULL AND ts.insee = p.insee
                               AND ts.section = p.prefixe || p.section
LEFT JOIN foncier.ta_courant tc ON tc.siren = '200040715' AND tc.idu IS NULL AND tc.section IS NULL AND tc.insee = p.insee
LEFT JOIN foncier.ta_courant d ON d.siren = '223800012' AND d.zone_application = 'Départementale';
ALTER TABLE foncier.parcelle_ta ADD PRIMARY KEY (idu);

-- Diffusion.
CREATE OR REPLACE VIEW diffusion.parcelle_argile AS SELECT idu::text AS idu, classe, part FROM foncier.parcelle_argile;
CREATE OR REPLACE VIEW diffusion.parcelle_sis AS SELECT idu::text AS idu, id_inventaire, nom, part FROM foncier.parcelle_sis;
CREATE OR REPLACE VIEW diffusion.parcelle_pprt AS
SELECT pp.idu::text AS idu, z.id_gaspar, z.nom, z.codezone, z.typereg, z.urlfic, pp.part
FROM foncier.parcelle_pprt pp JOIN planif.pprt_zone z USING (gid);
CREATE OR REPLACE VIEW diffusion.ppr_commune AS
SELECT insee::text AS insee, id_gaspar, famille, libelle, modele, date_modification, zonage_existe, types FROM planif.ppr;
CREATE OR REPLACE VIEW diffusion.commune_risque AS SELECT insee::text AS insee, sismicite_code, sismicite, radon_classe
FROM ref.commune_risque;
CREATE OR REPLACE VIEW diffusion.parcelle_ta AS
SELECT idu::text AS idu, taux_communal::float AS taux_communal, origine, date_effet, taux_departemental::float AS taux_departemental,
       date_effet_departement FROM foncier.parcelle_ta;

GRANT SELECT ON diffusion.parcelle_argile, diffusion.parcelle_sis, diffusion.parcelle_pprt, diffusion.ppr_commune,
                diffusion.commune_risque, diffusion.parcelle_ta TO urba_lecteur;
