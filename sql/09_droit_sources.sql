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
