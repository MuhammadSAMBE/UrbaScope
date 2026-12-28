-- Droit des sols : totaux conservés par l'agrégation, chronologie des dossiers fictifs.
DO $$
DECLARE
    n bigint;
    m bigint;
BEGIN
    SELECT count(*) INTO n FROM ads.sitadel;
    SELECT sum(nb) INTO m FROM diffusion.sitadel_precision;
    ASSERT n = m, format('précision : %s autorisations comptées sur %s', m, n);
    -- La grille reprend toutes les autorisations localisées à la parcelle ou à la section, et elles seules.
    SELECT count(*) INTO n FROM ads.sitadel WHERE precision IN ('parcelle', 'section');
    SELECT sum(nb) INTO m FROM diffusion.sitadel_carreau;
    ASSERT n = m, format('carreaux : %s autorisations sur %s localisées', m, n);
    SELECT count(*) INTO n FROM ads.sitadel;
    SELECT sum(nb) INTO m FROM diffusion.sitadel_commune;
    ASSERT n = m, format('communes : %s autorisations sur %s', m, n);
    SELECT count(*) INTO n FROM ads.sitadel WHERE precision = 'parcelle' AND idu IS NULL;
    ASSERT n = 0, format('%s autorisations à la parcelle sans identifiant', n);
    SELECT count(*) INTO n FROM ads.dossier
    WHERE date_complet < date_depot OR date_decision < date_complet OR date_limite < date_complet;
    ASSERT n = 0, format('%s dossiers fictifs hors chronologie', n);
    SELECT count(*) INTO n FROM ads.evenement e JOIN ads.dossier d ON d.id = e.dossier_id WHERE e.date_evenement > d.date_reference;
    ASSERT n = 0, format('%s étapes postérieures à la date de référence', n);
    -- Le permis de démolir ne relève que de l'architecte des Bâtiments de France dans ce jeu.
    SELECT count(*) INTO n FROM ads.consultation c JOIN ads.dossier d ON d.id = c.dossier_id
    WHERE d.type_dau = 'PD' AND c.service <> 'Architecte des Bâtiments de France';
    ASSERT n = 0, format('%s consultations hors ABF pour un permis de démolir', n);
END $$;
