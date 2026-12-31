-- Mémoire du PLUi, « et après » : autorisations Sitadel et ventes DVF avant et après chaque procédure qui change le zonage.
-- Deux groupes : les parcelles changées, et leurs voisines à moins de 300 m, de même type de zone, sans changement.
-- Les deux fenêtres ont la même durée, au plus deux ans, bornée par la fin des données. Ce sont des effectifs :
-- un écart entre groupes ne prouve pas un effet du changement de zone.

-- Passages retenus : zonage changé et procédure de règlement graphique rattachée. Date d'effet : celle de la procédure.
DROP TABLE IF EXISTS planif.memoire_apres_passage CASCADE;
CREATE TABLE planif.memoire_apres_passage AS
WITH v AS (SELECT version, lag(version) OVER (ORDER BY version) AS precedente FROM planif.memoire_version),
p AS (
    SELECT v.version, v.precedente,
           (SELECT max(to_date(p.version, 'YYYYMMDD')) FROM planif.memoire_procedure p
            WHERE p.reglement_graphique AND p.version > v.precedente AND p.version <= v.version) AS effet
    FROM v WHERE v.precedente IS NOT NULL)
SELECT p.version, p.precedente, p.effet,
       -- Sitadel : jusqu'à la fin du dernier mois complet. DVF : du 01/01/2021 au 31/12/2025.
       least(730, (SELECT date_trunc('month', max(date_autorisation))::date - 1 FROM ads.sitadel) - p.effet,
             p.effet - '2013-01-01'::date) AS jours_sitadel,
       least(730, '2025-12-31'::date - p.effet, p.effet - '2021-01-01'::date) AS jours_dvf
FROM p
WHERE p.effet IS NOT NULL
  AND EXISTS (SELECT 1 FROM planif.memoire_parcelle x WHERE x.avant = p.precedente AND x.apres = p.version AND x.part > 0.05);

-- Type de zone de chaque parcelle à la version de départ : celui de la zone qui contient son point intérieur.
-- Zones découpées en petits polygones : le test du point dans la zone devient rapide.
DROP TABLE IF EXISTS planif.memoire_apres_zone;
CREATE UNLOGGED TABLE planif.memoire_apres_zone AS
SELECT s.version, o.typezone, ST_Subdivide(o.geom, 128) AS geom
FROM planif.memoire_apres_passage s
JOIN planif.memoire_objet o ON o.version = s.precedente AND o.geom_type = 'z';
CREATE INDEX ON planif.memoire_apres_zone USING gist (geom);

DROP TABLE IF EXISTS planif.memoire_apres_parcelle CASCADE;
CREATE TABLE planif.memoire_apres_parcelle AS
WITH changee AS (
    SELECT DISTINCT ON (s.version, x.idu) s.version, x.idu, x.classe
    FROM planif.memoire_apres_passage s
    JOIN planif.memoire_parcelle x ON x.avant = s.precedente AND x.apres = s.version AND x.part > 0.05
    ORDER BY s.version, x.idu, x.part DESC),
-- Candidates : parcelles à moins de 300 m d'une parcelle changée, sans aucune part changée pendant le passage.
candidate AS (
    SELECT DISTINCT c.version, v.idu
    FROM changee c
    JOIN planif.memoire_apres_passage s USING (version)
    JOIN foncier.parcelle p ON p.idu = c.idu
    JOIN foncier.parcelle v ON ST_DWithin(v.geom, p.geom, 300)
    WHERE NOT EXISTS (SELECT 1 FROM planif.memoire_parcelle x
                      WHERE x.avant = s.precedente AND x.apres = s.version AND x.idu = v.idu)),
typee AS (
    SELECT t.version, t.idu, z.typezone
    FROM (SELECT version, idu FROM changee UNION SELECT version, idu FROM candidate) t
    JOIN foncier.parcelle p ON p.idu = t.idu
    CROSS JOIN LATERAL (SELECT z.typezone FROM planif.memoire_apres_zone z
                        WHERE z.version = t.version AND ST_Intersects(z.geom, ST_PointOnSurface(p.geom)) LIMIT 1) z)
SELECT c.version, c.classe, 'changees'::text AS groupe, c.idu, t.typezone
FROM changee c JOIN typee t USING (version, idu)
UNION ALL
-- Voisine d'un groupe : à moins de 300 m d'une parcelle changée de la même classe et du même type de zone.
SELECT DISTINCT c.version, c.classe, 'voisines', v.idu, tv.typezone
FROM changee c
JOIN typee tc ON tc.version = c.version AND tc.idu = c.idu
JOIN foncier.parcelle p ON p.idu = c.idu
JOIN foncier.parcelle v ON ST_DWithin(v.geom, p.geom, 300)
JOIN candidate k ON k.version = c.version AND k.idu = v.idu
JOIN typee tv ON tv.version = k.version AND tv.idu = k.idu AND tv.typezone = tc.typezone;
DROP TABLE planif.memoire_apres_zone;

CREATE INDEX ON planif.memoire_apres_parcelle (idu);
CREATE INDEX ON planif.memoire_apres_parcelle (version, classe, groupe);

-- Effectifs par passage, classe et groupe. Sitadel : autorisations localisées à la parcelle seulement.
DROP TABLE IF EXISTS planif.memoire_apres CASCADE;
CREATE TABLE planif.memoire_apres AS
WITH g AS (SELECT version, classe, groupe, count(DISTINCT idu)::int AS parcelles FROM planif.memoire_apres_parcelle
           GROUP BY version, classe, groupe),
aut AS (
    SELECT a.version, a.classe, a.groupe,
           count(*) FILTER (WHERE z.date_autorisation <  s.effet)::int AS aut_avant,
           count(*) FILTER (WHERE z.date_autorisation >= s.effet)::int AS aut_apres,
           coalesce(sum(z.nb_lgt) FILTER (WHERE z.fichier = 'logements' AND z.date_autorisation <  s.effet), 0)::int AS lgt_avant,
           coalesce(sum(z.nb_lgt) FILTER (WHERE z.fichier = 'logements' AND z.date_autorisation >= s.effet), 0)::int AS lgt_apres
    FROM planif.memoire_apres_parcelle a
    JOIN planif.memoire_apres_passage s USING (version)
    JOIN ads.sitadel z ON z.idu = a.idu AND z.precision = 'parcelle' AND z.fichier IN ('logements', 'locaux')
         AND z.date_autorisation >= s.effet - s.jours_sitadel AND z.date_autorisation < s.effet + s.jours_sitadel
    WHERE s.jours_sitadel >= 365
    GROUP BY a.version, a.classe, a.groupe),
-- Une vente qui porte sur plusieurs parcelles d'un groupe ne compte qu'une fois.
ven AS (
    SELECT version, classe, groupe,
           count(*) FILTER (WHERE avant)::int AS ventes_avant, count(*) FILTER (WHERE NOT avant)::int AS ventes_apres
    FROM (SELECT DISTINCT a.version, a.classe, a.groupe, m.id_mutation, m.date_mutation < s.effet AS avant
          FROM planif.memoire_apres_parcelle a
          JOIN planif.memoire_apres_passage s USING (version)
          JOIN foncier.dvf_mutation m ON m.parcelle_ref = a.idu AND m.motif_exclusion IS NULL
               AND m.date_mutation >= s.effet - s.jours_dvf AND m.date_mutation < s.effet + s.jours_dvf
          WHERE s.jours_dvf >= 365) d
    GROUP BY version, classe, groupe)
SELECT g.version, s.effet, g.classe, g.groupe, g.parcelles,
       CASE WHEN s.jours_sitadel >= 365 THEN s.jours_sitadel END AS jours_sitadel,
       CASE WHEN s.jours_sitadel >= 365 THEN coalesce(aut.aut_avant, 0) END AS aut_avant,
       CASE WHEN s.jours_sitadel >= 365 THEN coalesce(aut.aut_apres, 0) END AS aut_apres,
       CASE WHEN s.jours_sitadel >= 365 THEN coalesce(aut.lgt_avant, 0) END AS lgt_avant,
       CASE WHEN s.jours_sitadel >= 365 THEN coalesce(aut.lgt_apres, 0) END AS lgt_apres,
       CASE WHEN s.jours_dvf >= 365 THEN s.jours_dvf END AS jours_dvf,
       CASE WHEN s.jours_dvf >= 365 THEN coalesce(ven.ventes_avant, 0) END AS ventes_avant,
       CASE WHEN s.jours_dvf >= 365 THEN coalesce(ven.ventes_apres, 0) END AS ventes_apres
FROM g JOIN planif.memoire_apres_passage s USING (version)
LEFT JOIN aut USING (version, classe, groupe)
LEFT JOIN ven USING (version, classe, groupe);

-- Prix médian au m² par typologie : seulement avec au moins 5 ventes dans le groupe et la période.
DROP TABLE IF EXISTS planif.memoire_apres_prix CASCADE;
CREATE TABLE planif.memoire_apres_prix AS
WITH d AS (
    SELECT DISTINCT a.version, a.classe, a.groupe, m.typologie, m.id_mutation, m.prix_m2,
           CASE WHEN m.date_mutation < s.effet THEN 'avant' ELSE 'apres' END AS periode
    FROM planif.memoire_apres_parcelle a
    JOIN planif.memoire_apres_passage s USING (version)
    JOIN foncier.dvf_mutation m ON m.parcelle_ref = a.idu AND m.motif_exclusion IS NULL AND m.prix_m2 IS NOT NULL
         AND m.date_mutation >= s.effet - s.jours_dvf AND m.date_mutation < s.effet + s.jours_dvf
    WHERE s.jours_dvf >= 365)
SELECT version, classe, groupe, typologie, periode, count(*)::int AS ventes,
       CASE WHEN count(*) >= 5 THEN round(percentile_cont(0.5) WITHIN GROUP (ORDER BY prix_m2)::numeric, -1)::int END AS prix_median
FROM d GROUP BY version, classe, groupe, typologie, periode;

-- Vues publiques. Le prix d'un groupe de moins de 5 ventes n'est jamais diffusé.
CREATE OR REPLACE VIEW diffusion.memoire_apres AS
SELECT a.*, s.precedente,
       (SELECT json_agg(json_build_object('typologie', p.typologie, 'periode', p.periode, 'ventes', p.ventes,
                                          'prix_median', p.prix_median) ORDER BY p.typologie, p.periode DESC)
        FROM planif.memoire_apres_prix p
        WHERE p.version = a.version AND p.classe = a.classe AND p.groupe = a.groupe) AS prix
FROM planif.memoire_apres a JOIN planif.memoire_apres_passage s USING (version);

CREATE OR REPLACE VIEW diffusion.memoire_apres_passage AS
SELECT s.version, s.precedente, s.effet,
       CASE WHEN s.jours_sitadel >= 365 THEN s.jours_sitadel END AS jours_sitadel,
       CASE WHEN s.jours_dvf >= 365 THEN s.jours_dvf END AS jours_dvf,
       (SELECT string_agg(p.procedure, ', ' ORDER BY p.version) FROM planif.memoire_procedure p
        WHERE p.reglement_graphique AND p.version > s.precedente AND p.version <= s.version) AS procedures
FROM planif.memoire_apres_passage s;

-- Part des autorisations Sitadel localisées à la parcelle : les autres ne peuvent pas être rattachées à un groupe.
CREATE OR REPLACE VIEW diffusion.memoire_apres_sitadel AS
SELECT round(100.0 * count(*) FILTER (WHERE precision = 'parcelle') / count(*))::int AS part_parcelle_pct
FROM ads.sitadel WHERE fichier IN ('logements', 'locaux') AND date_autorisation >= '2020-01-01';

GRANT SELECT ON diffusion.memoire_apres, diffusion.memoire_apres_passage, diffusion.memoire_apres_sitadel TO urba_lecteur;
