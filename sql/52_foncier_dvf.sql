-- Mutations DVF dédoublonnées et prix agrégés.
-- Une mutation est une vente. Ses lignes répètent la valeur foncière pour chaque lot,
-- chaque parcelle et chaque nature de culture : on ne compte la valeur qu'une fois.

DROP TABLE IF EXISTS foncier.dvf_mutation CASCADE;
CREATE TABLE foncier.dvf_mutation AS
WITH locaux AS (
    -- Un local apparaît une fois par nature de culture de sa parcelle : DISTINCT le ramène à une ligne.
    SELECT DISTINCT id_mutation, id_parcelle, type_local, surface_reelle_bati, nombre_pieces_principales, lot1_numero
    FROM foncier.dvf_ligne WHERE type_local IS NOT NULL
), l AS (
    SELECT id_mutation,
           count(*) FILTER (WHERE type_local = 'Maison') AS nb_maison,
           count(*) FILTER (WHERE type_local = 'Appartement') AS nb_appartement,
           count(*) FILTER (WHERE type_local LIKE 'Local%') AS nb_activite,
           count(*) FILTER (WHERE type_local = 'Dépendance') AS nb_dependance,
           sum(surface_reelle_bati) FILTER (WHERE type_local IN ('Maison', 'Appartement')) AS surface_bati,
           min(id_parcelle) FILTER (WHERE type_local IN ('Maison', 'Appartement')) AS parcelle_logement
    FROM locaux GROUP BY id_mutation
), terrains AS (
    SELECT DISTINCT id_mutation, id_parcelle, code_nature_culture, surface_terrain
    FROM foncier.dvf_ligne WHERE code_nature_culture IS NOT NULL
), t AS (
    SELECT id_mutation, sum(surface_terrain) AS surface_terrain,
           bool_and(code_nature_culture = 'AB') AS tout_a_batir,
           (array_agg(id_parcelle ORDER BY surface_terrain DESC NULLS LAST))[1] AS parcelle_terrain
    FROM terrains GROUP BY id_mutation
), m AS (
    SELECT id_mutation, min(date_mutation) AS date_mutation, min(nature_mutation) AS nature_mutation,
           min(valeur_fonciere) AS valeur, min(insee) AS insee,
           count(DISTINCT id_parcelle) AS nb_parcelles, count(DISTINCT numero_disposition) AS nb_dispositions
    FROM foncier.dvf_ligne GROUP BY id_mutation
)
SELECT m.id_mutation, m.date_mutation, extract(year FROM m.date_mutation)::int AS annee, m.nature_mutation,
       m.valeur, m.insee, m.nb_parcelles, m.nb_dispositions,
       coalesce(l.nb_maison, 0) AS nb_maison, coalesce(l.nb_appartement, 0) AS nb_appartement,
       coalesce(l.nb_activite, 0) AS nb_activite, coalesce(l.nb_dependance, 0) AS nb_dependance,
       l.surface_bati, t.surface_terrain,
       CASE
           WHEN l.nb_maison = 1 AND l.nb_appartement = 0 AND l.nb_activite = 0 THEN 'maison'
           WHEN l.nb_appartement = 1 AND l.nb_maison = 0 AND l.nb_activite = 0 THEN
                CASE WHEN m.nature_mutation = 'Vente en l''état futur d''achèvement' THEN 'appartement_neuf' ELSE 'appartement_ancien' END
           WHEN l.id_mutation IS NULL AND t.tout_a_batir THEN 'terrain_a_batir'
           ELSE 'autre'
       END AS typologie,
       coalesce(l.parcelle_logement, t.parcelle_terrain) AS parcelle_ref,
       NULL::text AS motif_exclusion,
       NULL::numeric AS prix_m2,
       NULL::text AS typezone,
       NULL::text AS zone_libelle
FROM m LEFT JOIN l USING (id_mutation) LEFT JOIN t USING (id_mutation);

-- Motifs d'exclusion du calcul des prix, dans l'ordre. Une vente exclue reste comptée au bilan.
UPDATE foncier.dvf_mutation SET motif_exclusion = CASE
    WHEN typologie = 'autre' AND (nb_maison + nb_appartement) > 1 THEN 'plusieurs logements (vente en bloc)'
    WHEN typologie = 'autre' AND nb_activite > 0 THEN 'local d''activité'
    WHEN typologie = 'autre' THEN 'type non suivi'
    WHEN nature_mutation NOT IN ('Vente', 'Vente en l''état futur d''achèvement', 'Vente terrain à bâtir') THEN 'échange ou adjudication'
    WHEN nb_dispositions > 1 THEN 'plusieurs dispositions'
    WHEN valeur IS NULL OR valeur <= 0 THEN 'valeur absente'
    WHEN typologie <> 'terrain_a_batir' AND coalesce(surface_bati, 0) < 9 THEN 'surface bâtie absente ou inférieure à 9 m²'
    WHEN typologie = 'terrain_a_batir' AND coalesce(surface_terrain, 0) < 50 THEN 'surface de terrain absente ou inférieure à 50 m²'
END;
UPDATE foncier.dvf_mutation
SET prix_m2 = valeur / CASE WHEN typologie = 'terrain_a_batir' THEN surface_terrain ELSE surface_bati END
WHERE motif_exclusion IS NULL;

-- Valeurs extrêmes : hors du 1er et du 99e centile de chaque type sur les cinq ans.
-- Ce sont souvent des ventes entre proches ou des erreurs de saisie de surface.
UPDATE foncier.dvf_mutation m SET motif_exclusion = 'prix au m² hors du 1er et du 99e centile', prix_m2 = NULL
FROM (SELECT typologie, percentile_cont(0.01) WITHIN GROUP (ORDER BY prix_m2) AS p1,
             percentile_cont(0.99) WITHIN GROUP (ORDER BY prix_m2) AS p99
      FROM foncier.dvf_mutation WHERE prix_m2 IS NOT NULL GROUP BY typologie) c
WHERE m.typologie = c.typologie AND m.prix_m2 IS NOT NULL AND (m.prix_m2 < c.p1 OR m.prix_m2 > c.p99);

-- Zone du PLUi actuel : zone dominante de la parcelle de référence. Une parcelle redécoupée depuis
-- la vente n'existe plus dans le cadastre : sa zone reste inconnue.
UPDATE foncier.dvf_mutation m SET typezone = z.typezone, zone_libelle = z.libelle
FROM (SELECT DISTINCT ON (pz.idu) pz.idu, zu.typezone, zu.libelle
      FROM foncier.parcelle_zone pz JOIN planif.zone_urba zu ON zu.gid = pz.zone_gid
      ORDER BY pz.idu, pz.part DESC) z
WHERE z.idu = m.parcelle_ref;

ALTER TABLE foncier.dvf_mutation ADD PRIMARY KEY (id_mutation);
CREATE INDEX ON foncier.dvf_mutation (typologie, annee);

-- Prix agrégés. Un groupe de moins de 5 ventes n'est pas publié (secret statistique, conditions DVF).
-- Seuls la médiane et l'effectif sortent : ni minimum ni maximum, qui désignent une vente précise.
DROP TABLE IF EXISTS foncier.dvf_prix CASCADE;
CREATE TABLE foncier.dvf_prix AS
WITH base AS (
    SELECT * FROM foncier.dvf_mutation WHERE prix_m2 IS NOT NULL
), g AS (
    SELECT CASE WHEN GROUPING(insee) = 0 THEN 'commune' WHEN GROUPING(typezone) = 0 THEN 'typezone'
                WHEN GROUPING(zone_libelle) = 0 THEN 'zone' ELSE 'metropole' END AS niveau,
           CASE WHEN GROUPING(insee) = 0 THEN insee WHEN GROUPING(typezone) = 0 THEN typezone
                WHEN GROUPING(zone_libelle) = 0 THEN zone_libelle ELSE '200040715' END AS code,
           typologie, annee,
           count(*)::int AS nb,
           round(percentile_cont(0.5) WITHIN GROUP (ORDER BY prix_m2))::int AS prix_m2_median,
           round(percentile_cont(0.5) WITHIN GROUP (ORDER BY CASE WHEN typologie = 'terrain_a_batir' THEN surface_terrain ELSE surface_bati END))::int AS surface_mediane
    FROM base
    GROUP BY GROUPING SETS ((insee, typologie, annee), (insee, typologie),
                            (typezone, typologie, annee), (typezone, typologie),
                            (zone_libelle, typologie),
                            (typologie, annee), (typologie))
)
SELECT * FROM g WHERE code IS NOT NULL AND nb >= 5;
CREATE INDEX ON foncier.dvf_prix (niveau, code, typologie);

-- Bilan des exclusions, pour la note de méthode.
DROP VIEW IF EXISTS diffusion.dvf_bilan CASCADE;
CREATE VIEW diffusion.dvf_bilan AS
SELECT typologie, coalesce(motif_exclusion, 'retenue') AS motif, count(*) AS nb
FROM foncier.dvf_mutation GROUP BY typologie, coalesce(motif_exclusion, 'retenue');

DROP VIEW IF EXISTS diffusion.dvf_prix CASCADE;
CREATE VIEW diffusion.dvf_prix AS
SELECT p.niveau, p.code, coalesce(c.nom, CASE p.niveau WHEN 'metropole' THEN 'Grenoble-Alpes Métropole' ELSE p.code END) AS libelle,
       p.typologie, p.annee, p.nb, p.prix_m2_median, p.surface_mediane
FROM foncier.dvf_prix p LEFT JOIN ref.commune c ON p.niveau = 'commune' AND c.insee = p.code;

GRANT SELECT ON diffusion.dvf_prix, diffusion.dvf_bilan TO urba_lecteur;

CREATE OR REPLACE VIEW diffusion.dvf_periode AS
SELECT min(date_mutation) AS debut, max(date_mutation) AS fin, count(*) FILTER (WHERE motif_exclusion IS NULL)::int AS retenues
FROM foncier.dvf_mutation;
GRANT SELECT ON diffusion.dvf_periode TO urba_lecteur;
