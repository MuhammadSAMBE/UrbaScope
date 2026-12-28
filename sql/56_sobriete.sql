-- Espace 5 : consommation d'espaces, trajectoire indicative et comparaison avec la population et les logements.
-- Trajectoire indicative : la moitié de la consommation 2011-2021 (loi n° 2021-1104, article 191), appliquée
-- à chaque commune, avec la surface minimale d'un hectare (loi n° 2023-630 du 20 juillet 2023). L'enveloppe légale
-- d'une commune vient du SRADDET puis du SCoT ; elle n'est pas chargée ici.

DROP VIEW IF EXISTS diffusion.conso_annuelle, diffusion.conso_bilan CASCADE;

CREATE VIEW diffusion.conso_annuelle AS
SELECT insee, annee, usage, round(surface_m2 / 10000, 3)::float AS surface_ha FROM foncier.conso_flux;

CREATE VIEW diffusion.conso_bilan AS
WITH f AS (
    SELECT insee,
           sum(surface_m2) FILTER (WHERE annee BETWEEN 2011 AND 2020) AS ref_m2,
           sum(surface_m2) FILTER (WHERE annee BETWEEN 2021 AND 2024) AS periode_m2,
           -- Flux du 1er janvier 2012 au 1er janvier 2023, entre les recensements 2012 et 2023.
           sum(surface_m2) FILTER (WHERE annee BETWEEN 2012 AND 2022) AS rp_m2,
           sum(surface_m2) FILTER (WHERE annee BETWEEN 2012 AND 2022 AND usage = 'habitat') AS rp_habitat_m2
    FROM foncier.conso_flux GROUP BY insee
), rp AS (
    SELECT insee,
           max(valeur) FILTER (WHERE annee = 2012 AND mesure = 'population') AS pop12,
           max(valeur) FILTER (WHERE annee = 2023 AND mesure = 'population') AS pop23,
           max(valeur) FILTER (WHERE annee = 2012 AND mesure = 'logements') AS log12,
           max(valeur) FILTER (WHERE annee = 2023 AND mesure = 'logements') AS log23,
           max(valeur) FILTER (WHERE annee = 2012 AND mesure = 'logements_vacants') AS vac12,
           max(valeur) FILTER (WHERE annee = 2023 AND mesure = 'logements_vacants') AS vac23
    FROM obs.rp_serie GROUP BY insee
), sit AS (
    -- Logements autorisés (Sitadel), mêmes années que les flux du Cerema de la période en cours.
    SELECT insee, sum(nb_lgt) AS lgt_autorises FROM ads.sitadel
    WHERE fichier = 'logements' AND etat <> 4 AND extract(year FROM date_autorisation) BETWEEN 2021 AND 2024 GROUP BY insee
)
SELECT c.insee, c.nom,
       round(c.surface_commune_m2 / 10000)::int AS surface_commune_ha,
       round(f.ref_m2 / 10000, 2)::float AS ref_2011_2021_ha,
       round(f.periode_m2 / 10000, 2)::float AS conso_2021_2025_ha,
       round(greatest(f.ref_m2 / 2, 10000) / 10000, 2)::float AS enveloppe_ha,
       (f.ref_m2 / 2 < 10000) AS garantie_1ha,
       round(100 * f.periode_m2 / greatest(f.ref_m2 / 2, 10000))::int AS part_enveloppe_pct,
       round(10000 * f.ref_m2 / c.surface_commune_m2 / 100, 2)::float AS ref_pour_100ha,
       round(f.rp_m2 / 10000, 2)::float AS conso_2012_2023_ha,
       round(rp.pop12)::int AS pop_2012, round(rp.pop23)::int AS pop_2023,
       round(rp.log12)::int AS logements_2012, round(rp.log23)::int AS logements_2023,
       round(rp.vac12)::int AS vacants_2012, round(rp.vac23)::int AS vacants_2023,
       -- m² d'habitat consommés par logement supplémentaire, quand le parc a augmenté.
       CASE WHEN rp.log23 - rp.log12 >= 1 THEN round(f.rp_habitat_m2 / (rp.log23 - rp.log12))::int END AS m2_habitat_par_logement,
       coalesce(sit.lgt_autorises, 0)::int AS logements_autorises_2021_2024
FROM foncier.conso_commune c JOIN f USING (insee) LEFT JOIN rp USING (insee) LEFT JOIN sit USING (insee);

GRANT SELECT ON diffusion.conso_annuelle, diffusion.conso_bilan TO urba_lecteur;
