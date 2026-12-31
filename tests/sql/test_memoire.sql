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
