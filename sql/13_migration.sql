-- Migration d'un document vers le standard CNIG PLU v2024 rev. 2025-06.
-- Principe : seules les transformations sûres sont appliquées. Un cas ambigu est conservé tel
-- quel et noté au journal avec une proposition. Rien n'est inventé : un attribut sans source
-- reste vide et passe « à compléter ». Le document source n'est jamais modifié.

CREATE TABLE IF NOT EXISTS planif.migration_regle (
    code        text PRIMARY KEY,
    objet       text NOT NULL,
    source      text NOT NULL,
    cible       text NOT NULL,
    traitement  text NOT NULL CHECK (traitement IN ('automatique', 'supprimé', 'ambigu', 'à compléter')),
    page        integer NOT NULL,
    explication text NOT NULL
);

CREATE TABLE IF NOT EXISTS planif.migration_journal (
    id      bigserial PRIMARY KEY,
    cible   text NOT NULL,
    regle   text NOT NULL REFERENCES planif.migration_regle ON DELETE CASCADE,
    couche  text NOT NULL,
    gid     bigint,
    avant   text,
    apres   text,
    proposition text,
    date    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS migration_journal_idx ON planif.migration_journal (cible, regle);

-- Mise à jour sans DELETE : un DELETE viderait le journal par la clé étrangère.
INSERT INTO planif.migration_regle VALUES
('M01', 'DOC_URBA', 'NOMPROC MC<n>, MJ<n>', 'NOMPROC MEC<n>, MAJ<n>', 'automatique', 26,
 'La v2024 renomme les codes MC et MJ (suivi des versions, page 4).'),
('M02', 'DOC_URBA', 'ETAT, TYPEREF sur un chiffre', 'code sur deux chiffres', 'automatique', 25,
 'Les listes EtatDocumentType et ReferentielSaisieType utilisent 01 à 09.'),
('M03', 'DOC_URBA', 'TYPEDOC en casse mixte', 'TYPEDOC en majuscules', 'automatique', 25,
 'PLUi et PLUI désignent le même type ; la liste écrit PLUI.'),
('M04', 'DOC_URBA', 'absent', 'NOMRAPP, URLRAPP', 'à compléter', 20,
 'Attributs ajoutés en 2025. Le nom du rapport de présentation ne se déduit pas des données.'),
('M05', 'DOC_URBA', 'URLPLAN vers le règlement écrit', 'URLPLAN vers le règlement graphique', 'ambigu', 20,
 'L''adresse du plan de zonage n''est pas connue : la valeur est conservée.'),
('M06', 'ZONE_URBA', 'INSEE, DATAPPRO, IDZONE', 'supprimés', 'supprimé', 21,
 'Attributs de la v2017 absents de la v2024. Une valeur non nulle est gardée au journal.'),
('M07', 'ZONE_URBA', 'DESTDOMI', 'FORMDOMI', 'ambigu', 27,
 'Les deux listes de codes ne se correspondent pas une à une : pas de conversion automatique.'),
('M08', 'ZONE_URBA', 'absent', 'FORMDOMI, DESTOUI, DESTCDT, DESTNON', 'à compléter', 21,
 'Attributs ajoutés en v2022-09. Ils décrivent le règlement de chaque zone.'),
('M09', 'ZONE_URBA et PRESCRIPTION', 'LIB_IDZONE ou LIB_IDPSC vide', 'attribut non renseigné', 'automatique', 71,
 'Attribut optionnel dont la valeur vide est interdite. L''identifiant <IDURBA>_ZO<n> est proposé au journal.'),
('M10', 'ZONE_URBA', 'NOMFIC du plan de zonage', 'NOMFIC du règlement écrit', 'ambigu', 21,
 'NOMFIC doit désigner le règlement. Le fichier NOMREG est proposé, la valeur est conservée.'),
('M11', 'ZONE_URBA et PRESCRIPTION', 'absent', 'SYMBOLE', 'à compléter', 48,
 'Le numéro de symbole NNN relève du choix du producteur.'),
('M12', 'PRESCRIPTION', 'INSEE, DATAPPRO, IDPSC', 'supprimés', 'supprimé', 22,
 'Attributs de la v2017 absents de la v2024. Une valeur non nulle est gardée au journal.'),
('M13', 'PRESCRIPTION', 'absent', 'NATURE', 'à compléter', 22,
 'Attribut ajouté en v2022-09, propre à chaque prescription.'),
('M14', 'PRESCRIPTION', '18-05', '18-05 ou 18-15', 'ambigu', 32,
 'Depuis la v2024, 18-05 exclut les OAP de trame verte et bleue, codées 18-15.'),
('M15', 'PRESCRIPTION', 'code et géométrie incompatibles', 'code ou géométrie à revoir', 'ambigu', 30,
 'La révision 2025 fixe les géométries autorisées. Changer le code ou la géométrie est un choix du producteur.')
ON CONFLICT (code) DO UPDATE SET objet = EXCLUDED.objet, source = EXCLUDED.source, cible = EXCLUDED.cible,
    traitement = EXCLUDED.traitement, page = EXCLUDED.page, explication = EXCLUDED.explication;

CREATE OR REPLACE FUNCTION planif.migrer(p_source text, p_cible text)
RETURNS TABLE (regle text, traitement text, nb bigint)
LANGUAGE plpgsql AS $fn$
DECLARE
    src text := quote_ident(p_source);
    dst text := quote_ident(p_cible);
    t text;
    lettre text;
BEGIN
    IF p_cible IN ('planif', 'ref', 'foncier', 'diffusion', 'edition', 'ads', 'obs') OR p_cible = p_source THEN
        RAISE EXCEPTION 'schéma cible interdit : %', p_cible;
    END IF;
    EXECUTE format('DROP SCHEMA IF EXISTS %s CASCADE', dst);
    EXECUTE format('CREATE SCHEMA %s', dst);
    DELETE FROM planif.migration_journal j WHERE j.cible = p_cible;

    FOREACH t IN ARRAY ARRAY['doc_urba', 'doc_urba_com', 'zone_urba', 'prescription_surf', 'prescription_lin',
                             'prescription_pct', 'info_surf', 'info_lin', 'info_pct'] LOOP
        EXECUTE format('CREATE TABLE %1$s.%2$I (LIKE %3$s.%2$I INCLUDING DEFAULTS INCLUDING INDEXES)', dst, t, src);
        EXECUTE format('INSERT INTO %1$s.%2$I SELECT * FROM %3$s.%2$I', dst, t, src);
    END LOOP;

    ---------------------------------------------------------------- DOC_URBA
    EXECUTE format($q$
        INSERT INTO planif.migration_journal (cible, regle, couche, avant, apres)
        SELECT $1, 'M01', 'DOC_URBA', nomproc, regexp_replace(regexp_replace(nomproc, '^MC([0-9]*)$', 'MEC\1'), '^MJ([0-9]*)$', 'MAJ\1')
        FROM %1$s.doc_urba WHERE nomproc ~ '^M[CJ][0-9]*$';
        UPDATE %1$s.doc_urba SET nomproc = regexp_replace(regexp_replace(nomproc, '^MC([0-9]*)$', 'MEC\1'), '^MJ([0-9]*)$', 'MAJ\1')
        WHERE nomproc ~ '^M[CJ][0-9]*$';

        INSERT INTO planif.migration_journal (cible, regle, couche, avant, apres)
        SELECT $1, 'M02', 'DOC_URBA', 'ETAT ' || etat, lpad(etat, 2, '0') FROM %1$s.doc_urba WHERE etat ~ '^[1-9]$'
        UNION ALL
        SELECT $1, 'M02', 'DOC_URBA', 'TYPEREF ' || typeref, lpad(typeref, 2, '0') FROM %1$s.doc_urba WHERE typeref ~ '^[1-9]$';
        UPDATE %1$s.doc_urba SET etat = lpad(etat, 2, '0') WHERE etat ~ '^[1-9]$';
        UPDATE %1$s.doc_urba SET typeref = lpad(typeref, 2, '0') WHERE typeref ~ '^[1-9]$';

        INSERT INTO planif.migration_journal (cible, regle, couche, avant, apres)
        SELECT $1, 'M03', 'DOC_URBA', typedoc, upper(typedoc) FROM %1$s.doc_urba
        WHERE typedoc <> upper(typedoc) AND upper(typedoc) IN (SELECT code FROM ref.cnig_code WHERE liste = 'typedoc');
        UPDATE %1$s.doc_urba SET typedoc = upper(typedoc)
        WHERE typedoc <> upper(typedoc) AND upper(typedoc) IN (SELECT code FROM ref.cnig_code WHERE liste = 'typedoc');

        INSERT INTO planif.migration_journal (cible, regle, couche, avant, apres)
        SELECT $1, 'M04', 'DOC_URBA', NULL, NULL FROM %1$s.doc_urba
        WHERE coalesce(nomrapp, '') = '' AND coalesce(urlrapp, '') = '';

        INSERT INTO planif.migration_journal (cible, regle, couche, avant, apres, proposition)
        SELECT $1, 'M05', 'DOC_URBA', urlplan, urlplan, 'adresse du fichier ' || nomplan FROM %1$s.doc_urba
        WHERE coalesce(urlplan, '') <> '' AND regexp_replace(urlplan, '^.*/', '') = nomreg;

        ALTER TABLE %1$s.doc_urba DROP COLUMN IF EXISTS gpu_doc_id, DROP COLUMN IF EXISTS gpu_timestamp, DROP COLUMN IF EXISTS source_id;
    $q$, dst) USING p_cible;

    ---------------------------------------------------------------- ZONE_URBA
    EXECUTE format($q$
        INSERT INTO planif.migration_journal (cible, regle, couche, gid, avant)
        SELECT $1, 'M06', 'ZONE_URBA', gid, concat_ws(' ; ', 'INSEE=' || insee, 'DATAPPRO=' || datappro, 'IDZONE=' || idzone)
        FROM %1$s.zone_urba WHERE insee IS NOT NULL OR datappro IS NOT NULL OR idzone IS NOT NULL;

        INSERT INTO planif.migration_journal (cible, regle, couche, gid, avant, proposition)
        SELECT $1, 'M07', 'ZONE_URBA', gid, destdomi, 'choisir le code FORMDOMI (page 27)'
        FROM %1$s.zone_urba WHERE coalesce(destdomi, '') <> '';

        INSERT INTO planif.migration_journal (cible, regle, couche, gid)
        SELECT $1, 'M08', 'ZONE_URBA', gid FROM %1$s.zone_urba
        WHERE formdomi IS NULL OR destoui IS NULL OR destcdt IS NULL OR destnon IS NULL;

        INSERT INTO planif.migration_journal (cible, regle, couche, gid, avant, apres, proposition)
        SELECT $1, 'M09', 'ZONE_URBA', gid, '(vide)', NULL, idurba || '_ZO' || row_number() OVER (ORDER BY gid)
        FROM %1$s.zone_urba WHERE lib_idzone IS NOT NULL AND trim(lib_idzone) = '';
        UPDATE %1$s.zone_urba SET lib_idzone = NULL WHERE lib_idzone IS NOT NULL AND trim(lib_idzone) = '';

        INSERT INTO planif.migration_journal (cible, regle, couche, gid, avant, apres, proposition)
        SELECT $1, 'M10', 'ZONE_URBA', z.gid, z.nomfic, z.nomfic, nullif(d.nomreg, '')
        FROM %1$s.zone_urba z, (SELECT nomreg FROM %1$s.doc_urba ORDER BY idurba LIMIT 1) d
        WHERE z.nomfic ~ '_reglement_graphique_';

        INSERT INTO planif.migration_journal (cible, regle, couche, gid)
        SELECT $1, 'M11', 'ZONE_URBA', gid FROM %1$s.zone_urba WHERE coalesce(symbole, '') = '';

        ALTER TABLE %1$s.zone_urba DROP COLUMN insee, DROP COLUMN datappro, DROP COLUMN idzone, DROP COLUMN destdomi;
    $q$, dst) USING p_cible;

    ---------------------------------------------------------------- PRESCRIPTION
    FOREACH t IN ARRAY ARRAY['prescription_surf', 'prescription_lin', 'prescription_pct'] LOOP
        lettre := upper(left(split_part(t, '_', 2), 1));
        EXECUTE format($q$
            INSERT INTO planif.migration_journal (cible, regle, couche, gid, avant)
            SELECT $1, 'M12', upper(%2$L), gid, concat_ws(' ; ', 'INSEE=' || insee, 'DATAPPRO=' || datappro, 'IDPSC=' || idpsc)
            FROM %1$s.%2$I WHERE insee IS NOT NULL OR datappro IS NOT NULL OR idpsc IS NOT NULL;

            INSERT INTO planif.migration_journal (cible, regle, couche, gid, avant, apres, proposition)
            SELECT $1, 'M09', upper(%2$L), gid, '(vide)', NULL,
                   idurba || '_P' || %3$L || row_number() OVER (ORDER BY gid)
            FROM %1$s.%2$I WHERE lib_idpsc IS NOT NULL AND trim(lib_idpsc) = '';
            UPDATE %1$s.%2$I SET lib_idpsc = NULL WHERE lib_idpsc IS NOT NULL AND trim(lib_idpsc) = '';

            INSERT INTO planif.migration_journal (cible, regle, couche, gid)
            SELECT $1, 'M11', upper(%2$L), gid FROM %1$s.%2$I WHERE coalesce(symbole, '') = '';
            INSERT INTO planif.migration_journal (cible, regle, couche, gid)
            SELECT $1, 'M13', upper(%2$L), gid FROM %1$s.%2$I WHERE nature IS NULL;

            INSERT INTO planif.migration_journal (cible, regle, couche, gid, avant, apres, proposition)
            SELECT $1, 'M14', upper(%2$L), gid, '18-05', '18-05', '18-15 s''il s''agit d''une OAP de trame verte et bleue'
            FROM %1$s.%2$I WHERE typepsc = '18' AND stypepsc = '05';

            INSERT INTO planif.migration_journal (cible, regle, couche, gid, avant, apres, proposition)
            SELECT $1, 'M15', upper(%2$L), p.gid, p.typepsc || '-' || p.stypepsc || ' en ' || %4$L, p.typepsc || '-' || p.stypepsc,
                   'géométrie autorisée : ' || k.geometries
            FROM %1$s.%2$I p JOIN ref.cnig_code k
              ON k.standard = '2024-2025-06' AND k.liste = 'typepsc' AND k.code = p.typepsc AND k.sous_code = p.stypepsc
            WHERE position(%4$L IN k.geometries) = 0;

            ALTER TABLE %1$s.%2$I DROP COLUMN insee, DROP COLUMN datappro, DROP COLUMN idpsc;
        $q$, dst, t, CASE lettre WHEN 'S' THEN 'S' WHEN 'L' THEN 'L' ELSE 'P' END, lettre) USING p_cible;
    END LOOP;
    FOREACH t IN ARRAY ARRAY['info_surf', 'info_lin', 'info_pct'] LOOP
        EXECUTE format('ALTER TABLE %1$s.%2$I DROP COLUMN insee, DROP COLUMN datappro', dst, t);
    END LOOP;

    RETURN QUERY
    SELECT j.regle, r.traitement, count(*) FROM planif.migration_journal j JOIN planif.migration_regle r ON r.code = j.regle
    WHERE j.cible = p_cible GROUP BY j.regle, r.traitement ORDER BY j.regle;
END $fn$;
