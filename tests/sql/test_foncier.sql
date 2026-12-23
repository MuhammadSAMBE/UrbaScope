-- Foncier : secret des 5 ventes, bornes des candidats, cohérence des indicateurs.
DO $$
DECLARE
    n bigint;
BEGIN
    SELECT count(*) INTO n FROM foncier.dvf_prix WHERE nb < 5;
    ASSERT n = 0, format('%s groupes DVF de moins de 5 ventes', n);
    SELECT count(*) INTO n FROM foncier.dvf_mutation WHERE motif_exclusion IS NULL AND (prix_m2 IS NULL OR prix_m2 <= 0);
    ASSERT n = 0, format('%s mutations retenues sans prix au m²', n);
    SELECT count(*) INTO n FROM diffusion.parcelle_candidate WHERE typezone NOT IN ('U', 'AUc', 'AUs') OR surface_m2 < 150 OR bati_pct >= 30;
    ASSERT n = 0, format('%s candidats hors des bornes de diffusion', n);
    SELECT count(*) INTO n FROM foncier.parcelle_indicateur WHERE bati_m2 > surface_m2 * 1.01 OR part_inconstructible > 1.01 OR part_emprise > 1.01;
    ASSERT n = 0, format('%s parcelles avec une part supérieure à 100 %%', n);
    -- Les falaises du Vercors, au-dessus de Noyarey, dépassent 1 500 % en moyenne sur une parcelle.
    SELECT count(*) INTO n FROM foncier.parcelle_pente WHERE pente_pct < 0 OR pente_pct > 3000;
    ASSERT n = 0, format('%s pentes aberrantes', n);
    -- Fonction de secteur : la règle des 5 ventes vaut aussi pour un contour dessiné.
    SELECT count(*) INTO n FROM diffusion.dvf_secteur(ST_SetSRID(ST_MakeEnvelope(5.72, 45.186, 5.728, 45.191), 4326)) WHERE nb < 5;
    ASSERT n = 0, 'secteur dessiné : groupe de moins de 5 ventes';
END $$;
