-- Mémoire du PLUi : classement complet, morceaux au-dessus des seuils, parcelles cohérentes avec les morceaux.
DO $$
DECLARE
    n bigint;
BEGIN
    SELECT count(*) INTO n FROM planif.memoire_version;
    ASSERT n = 14, format('%s versions au lieu de 14', n);
    SELECT count(*) INTO n FROM planif.memoire_changement WHERE classe IS NULL OR lib_avant = lib_apres;
    ASSERT n = 0, format('%s morceaux sans classe ou sans changement de libellé', n);
    SELECT count(*) INTO n FROM planif.memoire_changement WHERE surface_m2 <= 50 OR ST_IsEmpty(ST_Buffer(geom, -1));
    ASSERT n = 0, format('%s morceaux sous les seuils de 50 m² ou de 2 m de large', n);
    SELECT count(*) INTO n FROM planif.memoire_changement c
     WHERE c.classe = 'vers_an' AND (c.type_apres NOT IN ('A', 'N') OR c.type_avant IN ('A', 'N'));
    ASSERT n = 0, format('%s passages en A ou N mal classés', n);
    -- Un morceau est rangé dans la commune de son point intérieur : une parcelle voisine peut être touchée sans morceau dans sa commune.
    SELECT count(*) INTO n FROM planif.memoire_parcelle WHERE part <= 0 OR part > 1.001;
    ASSERT n = 0, format('%s parcelles avec une part hors de ]0, 1]', n);
END $$;

-- Contrôle des versions : rien ne reste dans les tables du contrôle courant ; voisines sans aucune part changée.
DO $$
DECLARE
    n bigint;
BEGIN
    SELECT count(*) INTO n FROM planif.anomalie WHERE jeu LIKE 'memoire\_%';
    ASSERT n = 0, format('%s anomalies de versions laissées dans planif.anomalie', n);
    SELECT count(*) INTO n FROM planif.memoire_anomalie a JOIN planif.memoire_regle_exclue e ON e.code = a.regle;
    ASSERT n = 0, format('%s anomalies sur des règles écartées', n);
    SELECT count(*) INTO n FROM planif.memoire_apres_parcelle a JOIN planif.memoire_apres_passage s USING (version)
     JOIN planif.memoire_parcelle x ON x.avant = s.precedente AND x.apres = s.version AND x.idu = a.idu
     WHERE a.groupe = 'voisines';
    ASSERT n = 0, format('%s voisines avec une part changée', n);
    SELECT count(*) INTO n FROM planif.memoire_apres_prix WHERE prix_median IS NOT NULL AND ventes < 5;
    ASSERT n = 0, format('%s prix publiés sous 5 ventes', n);
    SELECT count(*) INTO n FROM diffusion.memoire_annonce WHERE statut <> 'annonce_retrouve' AND lecture IS NULL;
    ASSERT n = 0, format('%s écarts sans relecture', n);
END $$;
