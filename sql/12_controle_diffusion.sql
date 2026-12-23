-- Résultats du contrôle exposés à l'API et aux tuiles. Recréés après chaque contrôle.

DROP MATERIALIZED VIEW IF EXISTS diffusion.anomalie CASCADE;
DROP VIEW IF EXISTS diffusion.regle, diffusion.controle_bilan, diffusion.anomalie_l93 CASCADE;

CREATE VIEW diffusion.regle AS
SELECT code, famille, objet, libelle, gravite, reference, page, origine, explication,
       'https://cnig.gouv.fr/IMG/pdf/252212_standard_cnig_plu_v2024_rev2025-06.pdf#page=' || page AS lien
FROM planif.regle;

-- Les géométries sont simplifiées à 0,5 m pour les tuiles : l'anomalie se localise, elle ne se mesure pas ici.
-- Les règles systématiques sont exclues : elles recopieraient toute la couche.
CREATE MATERIALIZED VIEW diffusion.anomalie AS
SELECT a.id, a.jeu, a.regle, r.gravite, r.famille, a.couche, a.gid, a.valeur, a.message,
       a.insee::text AS insee, a.controle,
       ST_Transform(ST_SimplifyPreserveTopology(a.geom, 0.5), 3857) AS geom
FROM planif.anomalie a JOIN planif.regle r ON r.code = a.regle
WHERE a.geom IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM planif.controle_bilan b
                  WHERE b.jeu = a.jeu AND b.regle = a.regle AND b.couche = a.couche AND b.systematique);
CREATE UNIQUE INDEX ON diffusion.anomalie (id);
CREATE INDEX ON diffusion.anomalie (jeu, regle);
CREATE INDEX ON diffusion.anomalie USING gist (geom);

-- Repère ponctuel de chaque anomalie localisée : un trou de 1 m² reste visible à petite échelle.
CREATE MATERIALIZED VIEW diffusion.anomalie_repere AS
SELECT id, jeu, regle, gravite, couche, insee, ST_PointOnSurface(ST_MakeValid(geom)) AS geom
FROM diffusion.anomalie;
CREATE UNIQUE INDEX ON diffusion.anomalie_repere (id);
CREATE INDEX ON diffusion.anomalie_repere USING gist (geom);

-- Bilan par règle, pour le tableau de synthèse.
CREATE VIEW diffusion.controle_bilan AS
SELECT b.jeu, b.regle, r.gravite, r.famille, r.objet, r.libelle, r.page, r.origine, b.couche, b.nb, b.nb_objets,
       b.systematique, b.controle
FROM planif.controle_bilan b JOIN planif.regle r ON r.code = b.regle;

-- Vue pour les exports en Lambert 93, géométrie d'origine.
CREATE VIEW diffusion.anomalie_l93 AS
SELECT a.id, a.jeu, a.regle, r.gravite, r.famille, r.libelle AS libelle_regle, r.page AS page_standard,
       a.couche, a.gid, a.valeur, a.message, a.insee::text AS insee, c.nom AS commune, a.controle, a.geom
FROM planif.anomalie a
JOIN planif.regle r ON r.code = a.regle
LEFT JOIN ref.commune c ON c.insee = a.insee;

GRANT SELECT ON diffusion.regle, diffusion.anomalie, diffusion.anomalie_repere, diffusion.anomalie_l93, diffusion.controle_bilan TO urba_lecteur;
