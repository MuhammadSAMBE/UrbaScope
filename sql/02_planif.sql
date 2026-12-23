-- Modèle du document d'urbanisme, aligné sur le standard CNIG.
-- Les colonnes reprennent l'union des versions 2017 et 2024 telle que la diffuse le GPU,
-- pour pouvoir contrôler et migrer sans perdre d'attribut.
-- La géométrie reste de type générique : le contrôle Z07 doit voir les multipolygones.

CREATE TABLE IF NOT EXISTS planif.doc_urba (
    idurba        text PRIMARY KEY,
    typedoc       text,
    datappro      text,
    datefin       text,
    etat          text,
    nomproc       text,
    nomreg        text,
    urlreg        text,
    nomplan       text,
    urlplan       text,
    urlpe         text,
    siteweb       text,
    typeref       text,
    dateref       text,
    siren         text,
    nomrapp       text,
    urlrapp       text,
    gpu_doc_id    text,
    gpu_timestamp timestamptz,
    source_id     text REFERENCES ref.source
);

CREATE TABLE IF NOT EXISTS planif.doc_urba_com (
    idurba text NOT NULL REFERENCES planif.doc_urba ON DELETE CASCADE,
    insee  char(5) NOT NULL,
    PRIMARY KEY (idurba, insee)
);

CREATE TABLE IF NOT EXISTS planif.zone_urba (
    gid        bigint PRIMARY KEY,
    idurba     text NOT NULL,
    libelle    text,
    libelong   text,
    typezone   text,
    destdomi   text,
    formdomi   text,
    destoui    text,
    destcdt    text,
    destnon    text,
    nomfic     text,
    urlfic     text,
    insee      text,
    datappro   text,
    datvalid   text,
    lib_idzone text,
    idzone     text,
    symbole    text,
    geom       geometry(Geometry, 2154) NOT NULL
);
CREATE INDEX IF NOT EXISTS zone_urba_geom_idx ON planif.zone_urba USING gist (geom);
CREATE INDEX IF NOT EXISTS zone_urba_idurba_idx ON planif.zone_urba (idurba);

-- Prescriptions et informations : trois tables par géométrie, comme dans le standard.
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['prescription_surf', 'prescription_lin', 'prescription_pct'] LOOP
        EXECUTE format($f$
            CREATE TABLE IF NOT EXISTS planif.%1$I (
                gid       bigint PRIMARY KEY,
                idurba    text NOT NULL,
                libelle   text,
                txt       text,
                typepsc   text,
                stypepsc  text,
                nature    text,
                nomfic    text,
                urlfic    text,
                insee     text,
                datappro  text,
                datvalid  text,
                lib_idpsc text,
                idpsc     text,
                symbole   text,
                geom      geometry(Geometry, 2154) NOT NULL
            );
            CREATE INDEX IF NOT EXISTS %1$s_geom_idx ON planif.%1$I USING gist (geom);
            CREATE INDEX IF NOT EXISTS %1$s_type_idx ON planif.%1$I (typepsc, stypepsc);
        $f$, t);
    END LOOP;
    FOREACH t IN ARRAY ARRAY['info_surf', 'info_lin', 'info_pct'] LOOP
        EXECUTE format($f$
            CREATE TABLE IF NOT EXISTS planif.%1$I (
                gid       bigint PRIMARY KEY,
                idurba    text NOT NULL,
                libelle   text,
                txt       text,
                typeinf   text,
                stypeinf  text,
                nomfic    text,
                urlfic    text,
                insee     text,
                datappro  text,
                datvalid  text,
                lib_idinf text,
                symbole   text,
                geom      geometry(Geometry, 2154) NOT NULL
            );
            CREATE INDEX IF NOT EXISTS %1$s_geom_idx ON planif.%1$I USING gist (geom);
        $f$, t);
    END LOOP;
END $$;

-- Assiettes de servitudes d'utilité publique (standard CNIG SUP).
CREATE TABLE IF NOT EXISTS planif.servitude (
    gid       bigint NOT NULL,
    geom_type char(1) NOT NULL CHECK (geom_type IN ('s', 'l', 'p')),
    suptype   text,
    partition text,
    idass     text,
    nomass    text,
    typeass   text,
    idgen     text,
    nomsuplitt text,
    fichier   text,
    geom      geometry(Geometry, 2154) NOT NULL,
    PRIMARY KEY (gid, geom_type)
);
CREATE INDEX IF NOT EXISTS servitude_geom_idx ON planif.servitude USING gist (geom);
