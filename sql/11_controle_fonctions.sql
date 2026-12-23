-- Fonctions du contrôle CNIG. Le contrôle lit un schéma qui a la structure de planif :
-- le PLUi chargé, le jeu de test, la sortie de la migration ou un brouillon d'édition.

-- Date AAAAMMJJ réelle : to_date seul accepte 20260230 en le décalant.
CREATE OR REPLACE FUNCTION planif.est_date(s text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
    RETURN s ~ '^\d{8}$' AND to_char(to_date(s, 'YYYYMMDD'), 'YYYYMMDD') = s;
EXCEPTION WHEN others THEN
    RETURN false;
END $$;

-- Nom de pièce écrite selon le standard, page 51 et 52 :
-- <SIREN ou INSEE>_<DESIGNATION>[_<TYPE>_<SOUS-TYPE>][_<NUMERO>]_<DATAPPRO>[_<CodeDU>].pdf
CREATE OR REPLACE FUNCTION planif.nom_piece_conforme(nom text, prefixe text, datappro text) RETURNS boolean
LANGUAGE sql IMMUTABLE AS $$
    SELECT nom ~ ('^' || prefixe || '_'
        || '(procedure|jugement|rapport(_[A-Z]+[0-9]*)?|padd|reglement|reglement_graphique|oap'
        || '|prescription_(surf|lin|pct)|info_(surf|lin|pct)|liste_annexes|liste_SUP|plan_SUP|plan_de_secteurs)'
        || '(_[0-9]{2}_[0-9]{2})?(_[0-9]+)?_' || datappro || '(_[A-Za-z0-9]+)?\.pdf$')
$$;

-- Préfixe des noms : SIREN pour un PLUi, INSEE pour un PLU (page 51).
CREATE OR REPLACE FUNCTION planif.prefixe_doc(idurba text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
    SELECT split_part(idurba, '_', 1)
$$;

-- Bilan par règle et couche. Une règle est systématique quand elle touche chaque objet de
-- la couche : la carte la signale sans recopier toutes les géométries.
CREATE OR REPLACE FUNCTION planif.bilan(p_jeu text, p_schema text) RETURNS void
LANGUAGE plpgsql AS $fn$
DECLARE
    t text;
    n bigint;
BEGIN
    DELETE FROM planif.controle_bilan b WHERE b.jeu = p_jeu;
    FOREACH t IN ARRAY ARRAY['doc_urba', 'doc_urba_com', 'zone_urba', 'prescription_surf', 'prescription_lin',
                             'prescription_pct', 'info_surf', 'info_lin', 'info_pct'] LOOP
        EXECUTE format('SELECT count(*) FROM %I.%I', p_schema, t) INTO n;
        INSERT INTO planif.controle_bilan (jeu, schema_source, regle, couche, nb, nb_objets)
        SELECT p_jeu, p_schema, a.regle, a.couche, count(*), n
        FROM planif.anomalie a WHERE a.jeu = p_jeu AND a.couche = upper(t) GROUP BY a.regle, a.couche;
    END LOOP;
END $fn$;

CREATE OR REPLACE FUNCTION planif.controler(p_jeu text, p_schema text DEFAULT 'planif')
RETURNS TABLE (regle text, nb bigint)
LANGUAGE plpgsql AS $fn$
DECLARE
    s text := quote_ident(p_schema);
    t text;
    lettre text;
    liste text;
    objet text;
    col_id text;
    c text;
    n bigint;
    idu text;
    dap text;
BEGIN
    DELETE FROM planif.anomalie a WHERE a.jeu = p_jeu AND a.regle <> 'L01';

    -- Document de référence : la première ligne si D01 en trouve plusieurs.
    EXECUTE format('SELECT idurba, datappro FROM %s.doc_urba ORDER BY idurba LIMIT 1', s) INTO idu, dap;

    ---------------------------------------------------------------- DOC_URBA
    EXECUTE format($q$
        INSERT INTO planif.anomalie (jeu, idurba, regle, couche, valeur, message)
        SELECT $1, $2, 'D01', 'DOC_URBA', n::text,
               CASE WHEN n = 0 THEN 'Aucun document dans DOC_URBA' ELSE n || ' documents dans DOC_URBA' END
        FROM (SELECT count(*) AS n FROM %s.doc_urba) d WHERE n <> 1
    $q$, s) USING p_jeu, idu;

    EXECUTE format($q$
        INSERT INTO planif.anomalie (jeu, idurba, regle, couche, valeur, message)
        SELECT $1, d.idurba, r.regle, 'DOC_URBA', r.valeur, r.message
        FROM %s.doc_urba d
        CROSS JOIN LATERAL (VALUES
            ('D02', d.idurba,
             CASE
                WHEN coalesce(d.idurba, '') !~ '^([0-9]{9}_PLUI|[0-9AB]{5}_PLU)_[0-9]{8}(_[A-Za-z0-9]+)?$'
                    THEN 'IDURBA hors de la forme <SIREN>_PLUI_<DATAPPRO> ou <INSEE>_PLU_<DATAPPRO>'
                WHEN split_part(d.idurba, '_', 3) <> coalesce(d.datappro, '')
                    THEN 'La date de IDURBA (' || split_part(d.idurba, '_', 3) || ') diffère de DATAPPRO (' || coalesce(d.datappro, 'vide') || ')'
                WHEN d.typedoc = 'PLUI' AND split_part(d.idurba, '_', 1) <> coalesce(d.siren, '')
                    THEN 'Le SIREN de IDURBA diffère de l''attribut SIREN (' || coalesce(d.siren, 'vide') || ')'
             END),
            ('D03', d.datappro,
             CASE WHEN NOT planif.est_date(coalesce(d.datappro, '')) THEN 'DATAPPRO absente ou hors format AAAAMMJJ' END),
            ('D04', d.typedoc,
             CASE WHEN NOT EXISTS (SELECT 1 FROM ref.cnig_code k WHERE k.standard = '2024-2025-06' AND k.liste = 'typedoc' AND k.code = d.typedoc)
                  THEN 'TYPEDOC « ' || coalesce(d.typedoc, '') || ' » absent de DocumentUrbaType' END),
            ('D05', d.etat,
             CASE WHEN NOT EXISTS (SELECT 1 FROM ref.cnig_code k WHERE k.standard = '2024-2025-06' AND k.liste = 'etat' AND k.code = d.etat)
                  THEN 'ETAT « ' || coalesce(d.etat, '') || ' » absent de EtatDocumentType (codes 01 à 09)' END),
            ('D06', d.nomproc, (
             SELECT CASE
                WHEN coalesce(d.nomproc, '') = '' THEN 'NOMPROC vide : attribut obligatoire depuis la v2022-09'
                WHEN k.code IS NULL AND p.code IN ('MC', 'MJ')
                    THEN 'Code ' || p.code || ' de la v2017, renommé ' || CASE p.code WHEN 'MC' THEN 'MEC' ELSE 'MAJ' END || ' en v2024'
                WHEN k.code IS NULL THEN 'Code « ' || p.code || ' » absent de ProcedureUrbaType'
                WHEN k.numero AND p.num = '' THEN 'Le code ' || p.code || ' doit être suivi du numéro de procédure'
                WHEN NOT k.numero AND p.num <> '' THEN 'Le code ' || p.code || ' ne prend pas de numéro'
             END
             FROM (SELECT substring(coalesce(d.nomproc, '') FROM '^([A-Z]+)') AS code,
                          coalesce(substring(d.nomproc FROM '^[A-Z]+([0-9]+)$'), '') AS num) p
             LEFT JOIN ref.cnig_code k ON k.standard = '2024-2025-06' AND k.liste = 'nomproc' AND k.code = p.code)),
            ('D07', d.nomreg,
             CASE WHEN coalesce(d.nomreg, '') = '' AND coalesce(d.urlreg, '') = '' THEN 'NOMREG et URLREG vides' END),
            ('D08', d.nomrapp,
             CASE WHEN coalesce(d.nomrapp, '') = '' AND coalesce(d.urlrapp, '') = ''
                  THEN 'NOMRAPP et URLRAPP vides : attributs exigés depuis la révision 2025' END),
            ('D09', d.urlplan,
             CASE WHEN coalesce(d.urlplan, '') <> '' AND coalesce(d.nomreg, '') <> ''
                       AND regexp_replace(d.urlplan, '^.*/', '') = d.nomreg
                  THEN 'URLPLAN mène au fichier du règlement écrit (' || d.nomreg || ')' END),
            ('D11', d.dateref,
             CASE WHEN NOT planif.est_date(coalesce(d.dateref, '')) THEN 'DATEREF absente ou hors format AAAAMMJJ' END),
            ('D12', d.typeref,
             CASE WHEN NOT EXISTS (SELECT 1 FROM ref.cnig_code k WHERE k.standard = '2024-2025-06' AND k.liste = 'typeref' AND k.code = d.typeref)
                  THEN 'TYPEREF « ' || coalesce(d.typeref, '') || ' » absent de ReferentielSaisieType' END)
        ) AS r(regle, valeur, message)
        WHERE r.message IS NOT NULL
    $q$, s) USING p_jeu;

    EXECUTE format($q$
        INSERT INTO planif.anomalie (jeu, idurba, regle, couche, valeur, message, insee)
        SELECT $1, $2, 'D10', 'DOC_URBA_COM', dc.insee, 'Commune ' || dc.insee || ' absente du référentiel des communes de la Métropole', dc.insee
        FROM %1$s.doc_urba_com dc WHERE NOT EXISTS (SELECT 1 FROM ref.commune c WHERE c.insee = dc.insee)
        UNION ALL
        SELECT $1, $2, 'D10', 'DOC_URBA_COM', NULL, 'Aucune commune rattachée au document', NULL
        WHERE NOT EXISTS (SELECT 1 FROM %1$s.doc_urba_com)
    $q$, s) USING p_jeu, idu;

    ---------------------------------------------------------------- ZONE_URBA
    EXECUTE format($q$
        INSERT INTO planif.anomalie (jeu, idurba, regle, couche, gid, valeur, message, geom)
        SELECT $1, z.idurba, r.regle, 'ZONE_URBA', z.gid, r.valeur, r.message, z.geom
        FROM %s.zone_urba z
        CROSS JOIN LATERAL (VALUES
            ('Z01', NULL::text, CASE WHEN NOT ST_IsValid(z.geom) THEN ST_IsValidReason(z.geom) END),
            ('Z02', z.typezone,
             CASE WHEN NOT EXISTS (SELECT 1 FROM ref.cnig_code k WHERE k.standard = '2024-2025-06' AND k.liste = 'typezone' AND k.code = z.typezone)
                  THEN 'TYPEZONE « ' || coalesce(z.typezone, '') || ' » hors liste' END),
            ('Z03', NULL,
             CASE WHEN coalesce(trim(z.libelle), '') = '' OR coalesce(trim(z.idurba), '') = '' OR coalesce(trim(z.nomfic), '') = ''
                  THEN concat_ws(', ', CASE WHEN coalesce(trim(z.libelle), '') = '' THEN 'LIBELLE' END,
                                       CASE WHEN coalesce(trim(z.idurba), '') = '' THEN 'IDURBA' END,
                                       CASE WHEN coalesce(trim(z.nomfic), '') = '' THEN 'NOMFIC' END) || ' vide' END),
            ('Z06', z.lib_idzone, CASE WHEN z.lib_idzone IS NOT NULL AND trim(z.lib_idzone) = '' THEN 'LIB_IDZONE présent mais vide' END),
            ('Z07', ST_NumGeometries(z.geom)::text,
             CASE WHEN ST_NumGeometries(z.geom) > 1 THEN 'Zone en ' || ST_NumGeometries(z.geom) || ' parties' END),
            ('Z09', z.idurba, CASE WHEN z.idurba IS DISTINCT FROM $2 AND coalesce(trim(z.idurba), '') <> '' THEN 'IDURBA différent de DOC_URBA (' || $2 || ')' END),
            ('Z10', z.datvalid,
             CASE WHEN coalesce(z.datvalid, '') = '' THEN NULL
                  WHEN NOT planif.est_date(z.datvalid) THEN 'DATVALID hors format AAAAMMJJ'
                  WHEN planif.est_date($3) AND z.datvalid > $3 THEN 'DATVALID postérieure à DATAPPRO (' || $3 || ')' END),
            ('Z11', z.nomfic,
             CASE WHEN coalesce(z.nomfic, '') <> '' AND NOT planif.nom_piece_conforme(z.nomfic, planif.prefixe_doc($2), $3)
                  THEN 'NOMFIC hors convention de nommage' END),
            ('Z12', z.nomfic,
             CASE WHEN z.nomfic ~ '_reglement_graphique_' THEN 'NOMFIC désigne le plan de zonage' END),
            ('Z13', z.urlfic, CASE WHEN coalesce(z.urlfic, '') <> '' AND z.urlfic !~ '^https?://[^ ]+$' THEN 'URLFIC n''est pas une adresse web' END),
            ('Z14', z.libelle,
             CASE WHEN char_length(z.libelle) > 12 THEN 'LIBELLE de ' || char_length(z.libelle) || ' caractères (12 au plus)'
                  WHEN char_length(z.libelong) > 254 THEN 'LIBELONG de ' || char_length(z.libelong) || ' caractères (254 au plus)' END),
            ('Z15', z.symbole,
             CASE WHEN coalesce(z.symbole, '') <> '' AND z.symbole !~ ('^ZONE_' || coalesce(z.typezone, '') || '_[0-9]{3}$')
                  THEN 'SYMBOLE hors de la forme ZONE_' || coalesce(z.typezone, '?') || '_NNN' END),
            ('Z16', z.formdomi,
             CASE WHEN coalesce(z.formdomi, '') <> ''
                       AND NOT EXISTS (SELECT 1 FROM ref.cnig_code k WHERE k.standard = '2024-2025-06' AND k.liste = 'formdomi' AND k.code = z.formdomi)
                  THEN 'FORMDOMI « ' || z.formdomi || ' » hors liste' END)
        ) AS r(regle, valeur, message)
        WHERE r.message IS NOT NULL
    $q$, s) USING p_jeu, idu, dap;

    -- Z04 : recouvrements. Les géométries invalides sont réparées pour le calcul seulement.
    EXECUTE format($q$
        INSERT INTO planif.anomalie (jeu, idurba, regle, couche, gid, valeur, message, geom)
        SELECT $1, $2, 'Z04', 'ZONE_URBA', a.gid, round(ST_Area(i.g)::numeric, 1)::text,
               'Recouvrement de ' || round(ST_Area(i.g)::numeric, 1) || ' m² avec la zone ' || b.gid || ' (' || coalesce(b.libelle, '') || ')',
               i.g
        FROM %1$s.zone_urba a
        JOIN %1$s.zone_urba b ON a.gid < b.gid AND a.geom && b.geom AND ST_Intersects(a.geom, b.geom)
        CROSS JOIN LATERAL (SELECT ST_CollectionExtract(ST_Intersection(ST_MakeValid(a.geom), ST_MakeValid(b.geom)), 3) AS g) i
        WHERE NOT ST_Touches(a.geom, b.geom) AND ST_Area(i.g) > 1
    $q$, s) USING p_jeu, idu;

    -- Emprise du document : union des zones, puis emprise sans trous.
    DROP TABLE IF EXISTS pg_temp.ctl_emprise;
    EXECUTE format($q$
        CREATE TEMP TABLE ctl_emprise AS
        SELECT u.g AS zones,
               (SELECT ST_Union(ST_MakePolygon(ST_ExteriorRing(d.geom))) FROM ST_Dump(u.g) d) AS pleine
        FROM (SELECT ST_Union(ST_MakeValid(geom)) AS g FROM %s.zone_urba) u
    $q$, s);

    -- Z05 : trous intérieurs, entièrement entourés de zones.
    INSERT INTO planif.anomalie (jeu, idurba, regle, couche, valeur, message, geom)
    SELECT p_jeu, idu, 'Z05', 'ZONE_URBA', round(ST_Area(h.g)::numeric, 1)::text,
           'Trou de ' || round(ST_Area(h.g)::numeric, 1) || ' m² dans le zonage', h.g
    FROM ctl_emprise e
    CROSS JOIN LATERAL ST_Dump(e.zones) p
    CROSS JOIN LATERAL ST_DumpRings(p.geom) r
    CROSS JOIN LATERAL (SELECT r.geom AS g) h
    WHERE r.path[1] > 0 AND ST_Area(h.g) > 1;

    -- Z08 : écarts entre l'emprise et les communes rattachées. La limite du cadastre sert de
    -- référence, ADMIN EXPRESS à défaut. Seuls les écarts de plus de 2 m de large sont gardés.
    -- Le cadastre laisse des vides entre communes (cours d'eau non cadastrés, 69 ha sur la
    -- Métropole) : ces vides sont comblés, car le zonage doit justement les couvrir.
    EXECUTE format($q$
        INSERT INTO planif.anomalie (jeu, idurba, regle, couche, valeur, message, geom)
        WITH union_communes AS (
            SELECT ST_Union(coalesce(cc.geom, c.geom)) AS g
            FROM ref.commune c JOIN %s.doc_urba_com dc ON dc.insee = c.insee
            LEFT JOIN ref.commune_cadastre cc ON cc.insee = c.insee
        ), communes AS (
            SELECT (SELECT ST_Union(ST_MakePolygon(ST_ExteriorRing(d.geom))) FROM ST_Dump(u.g) d) AS g FROM union_communes u
        ), ecarts AS (
            SELECT 'lacune' AS sens, (ST_Dump(ST_Difference(c.g, e.pleine))).geom AS g FROM communes c, ctl_emprise e WHERE c.g IS NOT NULL
            UNION ALL
            SELECT 'débord', (ST_Dump(ST_Difference(e.pleine, c.g))).geom FROM communes c, ctl_emprise e WHERE c.g IS NOT NULL
        )
        SELECT $1, $2, 'Z08', 'ZONE_URBA', round(ST_Area(g)::numeric, 1)::text,
               CASE sens WHEN 'lacune' THEN 'Partie de commune non zonée' ELSE 'Zonage hors des communes' END
               || ' : ' || round(ST_Area(g)::numeric, 1) || ' m², largeur maximale ' || round((2 * (ST_MaximumInscribedCircle(g)).radius)::numeric, 1) || ' m',
               g
        FROM ecarts
        WHERE ST_Area(g) > 1 AND (ST_MaximumInscribedCircle(g)).radius > 1
    $q$, s) USING p_jeu, idu;

    ---------------------------------------------------------------- PRESCRIPTION et INFORMATION
    FOREACH t IN ARRAY ARRAY['prescription_surf', 'prescription_lin', 'prescription_pct', 'info_surf', 'info_lin', 'info_pct'] LOOP
        lettre := upper(left(split_part(t, '_', 2), 1));
        IF t LIKE 'prescription%' THEN
            liste := 'typepsc'; objet := 'PRESCRIPTION'; col_id := 'lib_idpsc';
        ELSE
            liste := 'typeinf'; objet := 'INFORMATION'; col_id := 'lib_idinf';
        END IF;
        EXECUTE format($q$
            INSERT INTO planif.anomalie (jeu, idurba, regle, couche, gid, valeur, message, geom)
            SELECT $1, p.idurba, r.regle, upper(%2$L), p.gid, r.valeur, r.message, p.geom
            FROM %1$s.%2$I p
            LEFT JOIN ref.cnig_code k ON k.standard = '2024-2025-06' AND k.liste = %3$L AND k.code = p.%4$I AND k.sous_code = p.%5$I
            CROSS JOIN LATERAL (VALUES
                (CASE %6$L WHEN 'PRESCRIPTION' THEN 'P01' ELSE 'I01' END, NULL::text,
                 CASE WHEN NOT ST_IsValid(p.geom) THEN ST_IsValidReason(p.geom) END),
                (CASE %6$L WHEN 'PRESCRIPTION' THEN 'P02' ELSE 'I02' END, p.%4$I || '-' || p.%5$I,
                 CASE WHEN k.code IS NULL AND coalesce(p.%4$I, '') <> '' AND coalesce(p.%5$I, '') <> ''
                      THEN 'Code ' || p.%4$I || '-' || p.%5$I || ' absent de la liste' END),
                (CASE %6$L WHEN 'PRESCRIPTION' THEN 'P03' ELSE 'I03' END, p.%4$I || '-' || p.%5$I,
                 CASE WHEN k.geometries IS NOT NULL AND position(%7$L IN k.geometries) = 0
                      THEN 'Code ' || p.%4$I || '-' || p.%5$I || ' : géométrie ' || %7$L || ' non autorisée (' || k.geometries || ')' END),
                (CASE %6$L WHEN 'PRESCRIPTION' THEN 'P04' ELSE 'I04' END, NULL,
                 CASE WHEN coalesce(trim(p.libelle), '') = '' OR coalesce(trim(p.idurba), '') = ''
                      THEN concat_ws(', ', CASE WHEN coalesce(trim(p.libelle), '') = '' THEN 'LIBELLE' END,
                                           CASE WHEN coalesce(trim(p.idurba), '') = '' THEN 'IDURBA' END) || ' vide' END),
                ('P05', NULL,
                 CASE WHEN %6$L = 'PRESCRIPTION' AND (coalesce(p.%4$I, '') = '' OR coalesce(p.%5$I, '') = '')
                      THEN 'TYPEPSC ou STYPEPSC vide' END),
                ('P06', p.%8$I,
                 CASE WHEN %6$L = 'PRESCRIPTION' AND p.%8$I IS NOT NULL AND trim(p.%8$I) = '' THEN 'LIB_IDPSC présent mais vide' END),
                ('P07', ST_NumGeometries(p.geom)::text,
                 CASE WHEN %6$L = 'PRESCRIPTION' AND ST_NumGeometries(p.geom) > 1 THEN 'Objet en ' || ST_NumGeometries(p.geom) || ' parties' END),
                ('P08', p.txt,
                 CASE WHEN %6$L = 'PRESCRIPTION' AND char_length(p.txt) > 10 THEN 'TXT de ' || char_length(p.txt) || ' caractères (10 au plus)' END),
                ('P09', p.datvalid,
                 CASE WHEN %6$L <> 'PRESCRIPTION' OR coalesce(p.datvalid, '') = '' THEN NULL
                      WHEN NOT planif.est_date(p.datvalid) THEN 'DATVALID hors format AAAAMMJJ'
                      WHEN planif.est_date($3) AND p.datvalid > $3 THEN 'DATVALID postérieure à DATAPPRO (' || $3 || ')' END),
                ('P10', NULL,
                 CASE WHEN %6$L = 'PRESCRIPTION' AND p.%4$I = '97' AND p.%5$I = '00' AND coalesce(p.nomfic, '') = ''
                      THEN 'NOMFIC vide pour une pièce écrite territorialisée' END),
                ('P11', p.nomfic,
                 CASE WHEN %6$L = 'PRESCRIPTION' AND coalesce(p.nomfic, '') <> '' AND NOT planif.nom_piece_conforme(p.nomfic, planif.prefixe_doc($2), $3)
                      THEN 'NOMFIC hors convention de nommage' END),
                ('P12', p.urlfic,
                 CASE WHEN %6$L = 'PRESCRIPTION' AND coalesce(p.urlfic, '') <> '' AND p.urlfic !~ '^https?://[^ ]+$'
                      THEN 'URLFIC n''est pas une adresse web' END)
            ) AS r(regle, valeur, message)
            WHERE r.message IS NOT NULL
        $q$, s, t, liste, 'type' || right(liste, 3), 'stype' || right(liste, 3), objet, lettre, col_id)
        USING p_jeu, idu, dap;

        -- P13 : objet qui sort de l'emprise du zonage, avec 1 m de tolérance.
        IF objet = 'PRESCRIPTION' THEN
            EXECUTE format($q$
                INSERT INTO planif.anomalie (jeu, idurba, regle, couche, gid, message, geom)
                SELECT $1, p.idurba, 'P13', upper(%2$L), p.gid, 'Objet en dehors de l''emprise du zonage', p.geom
                FROM %1$s.%2$I p, (SELECT ST_Buffer(pleine, 1) AS g FROM ctl_emprise) e
                WHERE ST_IsValid(p.geom) AND NOT ST_CoveredBy(p.geom, e.g)
            $q$, s, t) USING p_jeu;
        END IF;
    END LOOP;

    ---------------------------------------------------------------- Structure
    -- S01 : attribut du standard nul sur tous les objets. Un flux WFS ne dit pas si l'attribut
    -- manque au fichier déposé ou s'il est vide : le message garde les deux lectures.
    FOR t, c IN
        SELECT v.t, v.c FROM (VALUES
            ('zone_urba', 'libelle'), ('zone_urba', 'libelong'), ('zone_urba', 'typezone'), ('zone_urba', 'formdomi'),
            ('zone_urba', 'destoui'), ('zone_urba', 'destcdt'), ('zone_urba', 'destnon'), ('zone_urba', 'nomfic'),
            ('zone_urba', 'urlfic'), ('zone_urba', 'datvalid'), ('zone_urba', 'symbole'),
            ('prescription_surf', 'libelle'), ('prescription_surf', 'txt'), ('prescription_surf', 'nature'),
            ('prescription_surf', 'urlfic'), ('prescription_surf', 'datvalid'), ('prescription_surf', 'symbole'),
            ('prescription_lin', 'libelle'), ('prescription_lin', 'txt'), ('prescription_lin', 'nature'),
            ('prescription_lin', 'urlfic'), ('prescription_lin', 'datvalid'), ('prescription_lin', 'symbole'),
            ('prescription_pct', 'libelle'), ('prescription_pct', 'txt'), ('prescription_pct', 'nature'),
            ('prescription_pct', 'urlfic'), ('prescription_pct', 'datvalid'), ('prescription_pct', 'symbole')
        ) v(t, c)
    LOOP
        EXECUTE format('SELECT count(*) FROM %s.%I', s, t) INTO n;
        CONTINUE WHEN n = 0;
        EXECUTE format('SELECT count(*) FROM %s.%I WHERE %I IS NOT NULL', s, t, c) INTO n;
        IF n = 0 THEN
            INSERT INTO planif.anomalie (jeu, idurba, regle, couche, valeur, message)
            VALUES (p_jeu, idu, 'S01', upper(t), upper(c),
                    upper(c) || ' nul sur tous les objets : attribut absent du fichier déposé ou jamais renseigné');
        END IF;
    END LOOP;

    -- Commune de chaque anomalie localisée, pour le filtre par commune.
    UPDATE planif.anomalie a SET insee = c.insee
    FROM ref.commune c
    WHERE a.jeu = p_jeu AND a.insee IS NULL AND a.geom IS NOT NULL
      AND ST_Intersects(c.geom, ST_PointOnSurface(ST_MakeValid(a.geom)));
    -- Un débord hors des communes prend la commune la plus proche, à moins de 200 m.
    UPDATE planif.anomalie a SET insee = (
        SELECT c.insee FROM ref.commune c WHERE ST_DWithin(c.geom, a.geom, 200) ORDER BY c.geom <-> a.geom LIMIT 1)
    WHERE a.jeu = p_jeu AND a.insee IS NULL AND a.geom IS NOT NULL;

    PERFORM planif.bilan(p_jeu, p_schema);

    RETURN QUERY SELECT a.regle, count(*) FROM planif.anomalie a WHERE a.jeu = p_jeu GROUP BY a.regle ORDER BY a.regle;
END $fn$;
