-- Contrôle CNIG : rien sur le jeu propre, une anomalie par règle sur le jeu d'erreurs.
-- requiert : tests/jeux/jeu_controle.sql
DO $$
DECLARE
    n bigint;
    manquantes text;
BEGIN
    PERFORM planif.controler('sql_propre', 'jeu_propre');
    SELECT count(*) INTO n FROM planif.anomalie WHERE jeu = 'sql_propre';
    ASSERT n = 0, format('jeu propre : %s anomalies au lieu de 0', n);

    PERFORM planif.controler('sql_erreurs', 'jeu_erreurs');
    SELECT string_agg(code, ', ') INTO manquantes FROM planif.regle r
    WHERE code <> 'L01' AND (SELECT count(*) FROM planif.anomalie a WHERE a.jeu = 'sql_erreurs' AND a.regle = r.code) <> 1;
    ASSERT manquantes IS NULL, format('règles sans exactement une anomalie : %s', manquantes);
END $$;
