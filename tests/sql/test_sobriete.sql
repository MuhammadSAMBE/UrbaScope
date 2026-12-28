-- Sobriété foncière : unité des surfaces, totaux, cohérence de la trajectoire.
DO $$
DECLARE
    n bigint;
BEGIN
    SELECT count(*) INTO n FROM foncier.conso_commune WHERE abs(100 * naf11art25_m2 / surface_commune_m2 - part_consommee_1125_pct) > 0.06;
    ASSERT n = 0, format('%s communes où la part publiée ne correspond pas à des m²', n);
    SELECT count(*) INTO n FROM diffusion.conso_bilan WHERE enveloppe_ha < 1 OR conso_2021_2025_ha < 0 OR ref_2011_2021_ha < 0;
    ASSERT n = 0, format('%s communes avec une enveloppe ou une consommation hors bornes', n);
    SELECT count(*) INTO n FROM foncier.conso_flux WHERE surface_m2 < -10;
    ASSERT n = 0, format('%s flux négatifs au-delà d''un arrondi', n);
END $$;
