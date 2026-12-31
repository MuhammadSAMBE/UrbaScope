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

-- Mémoire du PLUi : une ligne par date de version déposée sur le Géoportail de l'urbanisme.
-- Chaque version garde ses tables CNIG dans son propre schéma memoire_AAAAMMJJ, pour le contrôle CNIG.
CREATE TABLE IF NOT EXISTS planif.memoire_version (
    version       text PRIMARY KEY,     -- date AAAAMMJJ du nom de l'archive
    gpu_id        text NOT NULL,        -- dépôt retenu : le dernier déposé pour cette date
    depot         timestamp NOT NULL,
    depots        integer NOT NULL,     -- nombre de dépôts pour cette date sur le Géoportail
    date_fichiers text NOT NULL,        -- date écrite dans le nom des fichiers, parfois différente
    nb_zones      integer,
    nb_prescriptions integer
);

-- Procédures du tableau officiel des évolutions du PLUi, avec la page qui les cite.
-- Certaines n'ont pas de dépôt propre sur le Géoportail : leur effet apparaît au dépôt suivant.
CREATE TABLE IF NOT EXISTS planif.memoire_procedure (
    version             text NOT NULL,
    procedure           text NOT NULL,
    reglement_graphique boolean NOT NULL,
    page                integer NOT NULL,
    PRIMARY KEY (version, procedure)
);

-- Objets de toutes les versions réunis, géométries réparées, pour comparer deux dates quelconques.
CREATE TABLE IF NOT EXISTS planif.memoire_objet (
    version   text NOT NULL,
    geom_type char(1) NOT NULL,         -- z zone, s surface, l ligne, p point
    gid       bigint NOT NULL,          -- identifiant dans le schéma de la version
    libelle   text,
    libelong  text,
    typezone  text,
    typepsc   text,
    stypepsc  text,
    txt       text,
    urlfic    text,
    geom      geometry(Geometry, 2154) NOT NULL,
    PRIMARY KEY (version, geom_type, gid)
);
CREATE INDEX IF NOT EXISTS memoire_objet_geom ON planif.memoire_objet USING gist (geom);

-- Hauteur et emprise au sol maximales de chaque zone, relues dans le règlement écrit par zone en vigueur.
-- 'Infinity' : non réglementée. NULL : pas de valeur unique lisible dans le règlement écrit.
CREATE TABLE IF NOT EXISTS ref.hauteur_emprise (
    libelle      text PRIMARY KEY,      -- zone ou secteur ; un libellé prend la ligne du plus long préfixe
    reglement    text NOT NULL,         -- nom du PDF dans Webcarto/Reglement_zonage
    hauteur_m    numeric,
    page_hauteur integer NOT NULL,
    emprise_pct  numeric,
    page_emprise integer NOT NULL,
    note         text
);

-- Zones des dépôts écartés (même date, dépôt plus ancien) : on vérifie à quelle version leur zonage correspond.
CREATE TABLE IF NOT EXISTS planif.memoire_ecarte_objet (
    gpu_id   text NOT NULL,
    version  text NOT NULL,
    depot    timestamp NOT NULL,
    gid      bigint NOT NULL,
    libelle  text,
    typezone text,
    geom     geometry(Geometry, 2154) NOT NULL,
    PRIMARY KEY (gpu_id, gid)
);

-- Contrôle CNIG des 14 versions. Seules les règles valables pour toutes sont gardées :
-- les archives suivent la structure de la v2017d, le contrôle suit la v2024 rev. 2025-06.
CREATE TABLE IF NOT EXISTS planif.memoire_regle_exclue (
    code   text PRIMARY KEY,
    raison text NOT NULL
);
INSERT INTO planif.memoire_regle_exclue (code, raison) VALUES
    ('D06', 'NOMPROC obligatoire depuis la v2022 ; MC et MJ renommés MEC et MAJ en v2024'),
    ('D08', 'NOMRAPP et URLRAPP ajoutés en 2025'),
    ('Z15', 'SYMBOLE ajouté en v2022'),
    ('Z16', 'FORMDOMI réintégré en v2022'),
    ('P03', 'géométries autorisées par code ajoutées en 2025'),
    ('I03', 'géométries autorisées par code ajoutées en 2025'),
    ('P11', 'pièces des OAP renommées en v2024'),
    ('S01', 'liste des attributs obligatoires changée en v2022 et en 2025'),
    ('D09', 'règle d''interprétation d''UrbaScope, pas du standard'),
    ('Z08', 'règle d''interprétation, mesurée sur les limites communales actuelles'),
    ('Z12', 'règle d''interprétation d''UrbaScope, pas du standard'),
    ('L01', 'liens vérifiés aujourd''hui : un lien ancien mort ne dit rien de la version déposée')
ON CONFLICT (code) DO UPDATE SET raison = EXCLUDED.raison;

-- Une anomalie par ligne. La clé suit l'anomalie d'une version à l'autre : règle, couche et géométrie
-- arrondie au centimètre, ou valeur pour une anomalie sans géométrie.
CREATE TABLE IF NOT EXISTS planif.memoire_anomalie (
    version text NOT NULL,
    regle   text NOT NULL,
    couche  text NOT NULL,
    gid     bigint,
    valeur  text,
    message text,
    insee   text,
    cle     text NOT NULL,
    point   geometry(Point, 2154)
);
CREATE INDEX IF NOT EXISTS memoire_anomalie_idx ON planif.memoire_anomalie (version, regle, cle);

-- Annoncé contre constaté : points des notices de la modification n°3 relus à la main (ref/plui/modification3_*.csv).
-- Une ligne par couple de zones annoncé ; un point qui annonce deux couples a deux lignes.
CREATE TABLE IF NOT EXISTS planif.memoire_annonce (
    insee     char(5) NOT NULL,
    point     text NOT NULL,
    volume    text NOT NULL,
    page      integer NOT NULL,
    lib_avant text NOT NULL,
    lib_apres text NOT NULL,
    parcelles text[] NOT NULL DEFAULT '{}',
    titre     text NOT NULL,
    PRIMARY KEY (insee, point, lib_avant, lib_apres)
);
-- Communes dont tous les points ont été lus, et ce que disent les points sans changement de zone.
CREATE TABLE IF NOT EXISTS planif.memoire_annonce_commune (
    insee       char(5) PRIMARY KEY,
    volume      text NOT NULL,
    points_lus  text NOT NULL,
    sans_zonage text NOT NULL
);
-- Lecture à la main de chaque écart : un écart reste à expliquer, ce n'est pas une faute.
CREATE TABLE IF NOT EXISTS planif.memoire_annonce_lecture (
    insee     char(5) NOT NULL,
    lib_avant text NOT NULL,
    lib_apres text NOT NULL,
    lecture   text NOT NULL,
    PRIMARY KEY (insee, lib_avant, lib_apres)
);
