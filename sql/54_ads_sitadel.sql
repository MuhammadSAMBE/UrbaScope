-- Localisation des autorisations Sitadel et agrégation sur une grille de 200 m.
-- Ni adresse, ni référence cadastrale, ni numéro de dossier ne sont diffusés : la carte montre des carreaux,
-- les tableaux des communes. Un carreau peut ne compter qu'une autorisation : sa position reste à 200 m près.

-- Sections du cadastre actuel, pour localiser une parcelle disparue depuis l'autorisation.
DROP TABLE IF EXISTS ads.section_cadastre;
CREATE TABLE ads.section_cadastre AS
SELECT insee, section, ST_PointOnSurface(ST_Union(geom)) AS geom FROM foncier.parcelle GROUP BY insee, section;
CREATE INDEX ON ads.section_cadastre (insee, section);

-- Sitadel n'a pas de préfixe cadastral et garde parfois les zéros de tête : on compare sans eux.
UPDATE ads.sitadel s SET idu = NULL, precision = NULL, geom = NULL;
UPDATE ads.sitadel s SET idu = p.idu, precision = 'parcelle', geom = ST_PointOnSurface(p.geom)
FROM foncier.parcelle p
WHERE p.insee = s.insee AND p.section = ltrim(upper(trim(s.section)), '0') AND p.numero = ltrim(trim(s.numero), '0');
UPDATE ads.sitadel s SET precision = 'section', geom = c.geom
FROM ads.section_cadastre c
WHERE s.precision IS NULL AND c.insee = s.insee AND c.section = ltrim(upper(trim(s.section)), '0');
UPDATE ads.sitadel s SET precision = 'commune', geom = ST_PointOnSurface(c.geom)
FROM ref.commune c WHERE s.precision IS NULL AND c.insee = s.insee;

DROP VIEW IF EXISTS diffusion.sitadel_precision;
CREATE VIEW diffusion.sitadel_precision AS
SELECT fichier, precision, count(*)::int AS nb FROM ads.sitadel GROUP BY fichier, precision;

-- Carreaux de 200 m en Lambert 93. Seules les localisations à la parcelle ou à la section y entrent.
DROP MATERIALIZED VIEW IF EXISTS diffusion.sitadel_carreau CASCADE;
CREATE MATERIALIZED VIEW diffusion.sitadel_carreau AS
WITH c AS (
    SELECT floor(ST_X(geom) / 200)::int AS cx, floor(ST_Y(geom) / 200)::int AS cy, *
    FROM ads.sitadel WHERE precision IN ('parcelle', 'section') AND date_autorisation IS NOT NULL
)
SELECT row_number() OVER ()::int AS id, cx * 200 + 100 AS x, cy * 200 + 100 AS y,
       extract(year FROM date_autorisation)::int AS annee, fichier, type_dau,
       count(*)::int AS nb,
       count(*) FILTER (WHERE etat = 4)::int AS nb_annule,
       coalesce(sum(nb_lgt), 0)::int AS nb_lgt,
       coalesce(sum(surf_loc_creee), 0)::int AS surf_loc,
       ST_Transform(ST_SetSRID(ST_MakePoint(cx * 200 + 100, cy * 200 + 100), 2154), 3857) AS geom
FROM c GROUP BY cx, cy, annee, fichier, type_dau;
CREATE INDEX ON diffusion.sitadel_carreau USING gist (geom);
CREATE INDEX ON diffusion.sitadel_carreau (annee);

DROP VIEW IF EXISTS diffusion.sitadel_commune;
CREATE VIEW diffusion.sitadel_commune AS
SELECT insee, extract(year FROM date_autorisation)::int AS annee, fichier, type_dau,
       count(*)::int AS nb, count(*) FILTER (WHERE etat = 4)::int AS nb_annule,
       count(*) FILTER (WHERE etat IN (5, 6))::int AS nb_commence,
       coalesce(sum(nb_lgt), 0)::int AS nb_lgt, coalesce(sum(nb_lgt_ind), 0)::int AS nb_lgt_ind,
       coalesce(sum(nb_lgt_col), 0)::int AS nb_lgt_col,
       coalesce(sum(surf_hab_creee), 0)::int AS surf_hab, coalesce(sum(surf_loc_creee), 0)::int AS surf_loc
FROM ads.sitadel WHERE date_autorisation IS NOT NULL
GROUP BY insee, annee, fichier, type_dau;

GRANT SELECT ON diffusion.sitadel_precision, diffusion.sitadel_carreau, diffusion.sitadel_commune TO urba_lecteur;
