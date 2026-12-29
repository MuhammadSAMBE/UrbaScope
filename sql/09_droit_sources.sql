-- Volet droit de l'urbanisme, bloc A : effet des prescriptions et page du règlement.

-- Effet d'un type de prescription, tiré du libellé CNIG et du texte du règlement (ref/plui/effets_prescriptions.csv).
CREATE TABLE IF NOT EXISTS ref.prescription_effet (
    typepsc text NOT NULL,
    stypepsc text NOT NULL,
    effet text NOT NULL CHECK (effet IN ('interdit', 'limite', 'oblige', 'protège', 'informe')),
    resume text NOT NULL,
    document text,
    page smallint,
    section text,
    PRIMARY KEY (typepsc, stypepsc)
);

-- Page du règlement de chaque prescription, avec la méthode qui l'a trouvée.
CREATE TABLE IF NOT EXISTS planif.prescription_regle (
    couche text NOT NULL CHECK (couche IN ('surf', 'lin', 'pct')),
    gid bigint NOT NULL,
    document text,
    url text,
    page smallint,
    methode text NOT NULL CHECK (methode IN ('identifiant', 'catégorie', 'sommaire', 'document', 'non trouvée')),
    PRIMARY KEY (couche, gid)
);

-- Article 1.1 des règlements de zone : logement neuf interdit ou soumis à condition (ref/plui/zones_logement.csv).
-- « secteur » : libellé où la règle s'applique seule ; « exception » : libellé où elle ne s'applique pas.
CREATE TABLE IF NOT EXISTS ref.zone_logement (
    reglement text PRIMARY KEY,
    regle text NOT NULL CHECK (regle IN ('interdit', 'conditionnel')),
    secteur text,
    exception text,
    page smallint NOT NULL,
    extrait text NOT NULL
);

-- Bloc B : servitudes d'utilité publique.
-- Catégories de la liste récapitulative du PLUi (annexe 1A1), avec références et services cités.
CREATE TABLE IF NOT EXISTS ref.sup_categorie (
    code text PRIMARY KEY,
    titre text NOT NULL,
    page smallint NOT NULL,
    references_texte text,
    services text,
    plan text,
    effet text CHECK (effet IN ('interdit', 'limite', 'oblige', 'protège', 'informe')),
    resume text,
    document text,
    document_page smallint
);

-- Communes citées dans la fiche d'une catégorie (recherche du nom dans le texte de la fiche).
CREATE TABLE IF NOT EXISTS ref.sup_categorie_commune (
    code text NOT NULL REFERENCES ref.sup_categorie,
    insee char(5) NOT NULL,
    PRIMARY KEY (code, insee)
);

-- Générateurs, servitudes, actes et gestionnaires du Géoportail de l'Urbanisme.
-- Du gestionnaire on garde le nom de l'organisme seul : ni correspondant, ni téléphone, ni courriel.
CREATE TABLE IF NOT EXISTS planif.sup_generateur (
    gid bigint NOT NULL,
    geom_type char(1) NOT NULL CHECK (geom_type IN ('s', 'l', 'p')),
    partition text NOT NULL,
    idgen text,
    idsup text,
    nomgen text,
    typegen text,
    modegenere text,
    nomsuplitt text,
    geom geometry(Geometry, 2154),
    PRIMARY KEY (gid, geom_type)
);
CREATE TABLE IF NOT EXISTS planif.sup_servitude (
    partition text NOT NULL,
    idsup text NOT NULL,
    idgest text,
    nomsuplitt text,
    categorie text,
    datemaj text,
    PRIMARY KEY (partition, idsup)
);
CREATE TABLE IF NOT EXISTS planif.sup_acte (
    partition text NOT NULL,
    idacte text NOT NULL,
    idsup text NOT NULL,
    nomacte text,
    typeacte text,
    decision text,
    datedecis date,
    url text,
    PRIMARY KEY (partition, idacte, idsup)
);
CREATE TABLE IF NOT EXISTS planif.sup_gestionnaire (
    partition text NOT NULL,
    idgest text NOT NULL,
    nomgest text,
    PRIMARY KEY (partition, idgest)
);

-- Bloc D : risques et taxe d'aménagement.
-- Séisme et radon par commune (API Géorisques).
CREATE TABLE IF NOT EXISTS ref.commune_risque (
    insee char(5) PRIMARY KEY,
    sismicite_code text,
    sismicite text,
    radon_classe text
);
-- Plans de prévention des risques connus de la base Gaspar, par commune.
CREATE TABLE IF NOT EXISTS planif.ppr (
    id_gaspar text NOT NULL,
    insee char(5) NOT NULL,
    famille text NOT NULL CHECK (famille IN ('PPRN', 'PPRT', 'PPRM')),
    libelle text,
    modele text,
    date_modification date,
    zonage_existe boolean,
    types jsonb,
    PRIMARY KEY (id_gaspar, insee)
);
-- Zonage réglementaire des PPRT de l'Isère (DDT de l'Isère, standard CNIG PPR).
CREATE TABLE IF NOT EXISTS planif.pprt_zone (
    gid int PRIMARY KEY,
    id_gaspar text,
    nom text,
    codezone text,
    typereg text,
    urlfic text,
    geom geometry(MultiPolygon, 2154) NOT NULL
);
-- Zonage réglementaire des PPRN de Grenoble et Meylan (DDT de l'Isère, standard COVADIS PPR).
-- idsup relie le plan à son enveloppe PM1 du GPU : la fiche remplace alors l'enveloppe par la zone.
CREATE TABLE IF NOT EXISTS planif.pprn_zone (
    gid int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_gaspar text NOT NULL,
    idsup text NOT NULL,
    codezone text,
    typereg text,
    nom text,
    geom geometry(MultiPolygon, 2154) NOT NULL
);
CREATE INDEX IF NOT EXISTS pprn_zone_geom ON planif.pprn_zone USING gist (geom);
-- Pièces de chaque plan : arrêté et échelle du zonage, règlement en vigueur.
CREATE TABLE IF NOT EXISTS planif.pprn_plan (
    id_gaspar text PRIMARY KEY,
    idsup text NOT NULL,
    libelle text NOT NULL,
    zonage text NOT NULL,
    reglement text NOT NULL
);
-- Exposition au retrait-gonflement des argiles : 1 faible, 2 moyenne, 3 forte.
CREATE TABLE IF NOT EXISTS planif.argile (
    gid int PRIMARY KEY,
    classe smallint NOT NULL CHECK (classe IN (1, 2, 3)),
    geom geometry(MultiPolygon, 2154) NOT NULL
);
-- Secteurs d'information sur les sols.
CREATE TABLE IF NOT EXISTS planif.sis (
    id_inventaire text PRIMARY KEY,
    nom text,
    insee char(5),
    geom geometry(MultiPolygon, 2154) NOT NULL
);
-- Taux de taxe d'aménagement votés (DGFiP, application DELTA). Ni parcelle ni section : taux de la commune.
CREATE TABLE IF NOT EXISTS foncier.ta_taux (
    siren text NOT NULL,
    zone_application text NOT NULL,
    insee char(5),
    idu char(14),
    -- Préfixe et section quand le taux vaut pour une section entière, sans numéro de parcelle.
    section char(5),
    date_effet date NOT NULL,
    date_fin date,
    taux numeric NOT NULL,
    def_prov text
);

-- Bloc F : objets du PLUi de chaque version déposée, pour comparer avant et après une procédure.
CREATE TABLE IF NOT EXISTS planif.plui_version_objet (
    gid       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    version   text NOT NULL,            -- date d'approbation AAAAMMJJ de l'archive
    geom_type char(1) NOT NULL,         -- z zone, s surface, l ligne, p point
    libelle   text,
    libelong  text,
    typezone  text,
    typepsc   text,
    stypepsc  text,
    txt       text,
    urlfic    text,
    geom      geometry(Geometry, 2154) NOT NULL
);
CREATE INDEX IF NOT EXISTS plui_version_objet_geom ON planif.plui_version_objet USING gist (geom);
CREATE INDEX IF NOT EXISTS plui_version_objet_version ON planif.plui_version_objet (version, geom_type);
