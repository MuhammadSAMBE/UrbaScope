-- Catalogue des règles de contrôle CNIG et table des anomalies.
-- Chaque règle cite la page du standard CNIG PLU v2024 rev. 2025-06 qui la justifie.
-- origine = 'standard' : exigence écrite. 'interprétation' : lecture d'UrbaScope, à discuter.

CREATE TABLE IF NOT EXISTS planif.regle (
    code        text PRIMARY KEY,
    famille     text NOT NULL,
    objet       text NOT NULL,
    libelle     text NOT NULL,
    gravite     text NOT NULL CHECK (gravite IN ('bloquant', 'majeur', 'mineur', 'information')),
    reference   text NOT NULL,
    page        integer,
    origine     text NOT NULL DEFAULT 'standard' CHECK (origine IN ('standard', 'interprétation')),
    explication text
);

CREATE TABLE IF NOT EXISTS planif.anomalie (
    id       bigserial PRIMARY KEY,
    jeu      text NOT NULL,
    idurba   text,
    regle    text NOT NULL REFERENCES planif.regle,
    couche   text NOT NULL,
    gid      bigint,
    valeur   text,
    message  text NOT NULL,
    insee    char(5),
    geom     geometry(Geometry, 2154),
    controle timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS anomalie_jeu_idx ON planif.anomalie (jeu, regle);
CREATE INDEX IF NOT EXISTS anomalie_geom_idx ON planif.anomalie USING gist (geom);

CREATE TABLE IF NOT EXISTS planif.controle_bilan (
    jeu           text NOT NULL,
    schema_source text NOT NULL,
    regle         text NOT NULL REFERENCES planif.regle ON DELETE CASCADE,
    couche        text NOT NULL,
    nb            bigint NOT NULL,
    nb_objets     bigint,
    systematique  boolean GENERATED ALWAYS AS (nb_objets > 1 AND nb = nb_objets) STORED,
    controle      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (jeu, regle, couche)
);

-- Le catalogue est rechargé à chaque fois : il fait partie du code, pas des données.
DROP TABLE IF EXISTS pg_temp._regle;
CREATE TEMP TABLE _regle (LIKE planif.regle);
INSERT INTO _regle (code, famille, objet, libelle, gravite, reference, page, origine, explication) VALUES
('D01','structure','DOC_URBA','DOC_URBA doit contenir une seule ligne, celle du document contrôlé','bloquant','§3.2, table DOC_URBA',20,'standard',NULL),
('D02','nommage','DOC_URBA','IDURBA ne suit pas la forme <SIREN>_PLUI_<DATAPPRO> (ou <INSEE>_PLU_<DATAPPRO>)','bloquant','§4.3, attribut IDURBA',47,'standard',NULL),
('D03','date','DOC_URBA','DATAPPRO n''est pas une date AAAAMMJJ valide','bloquant','§4.3, attributs de type DATE',47,'standard',NULL),
('D04','code','DOC_URBA','TYPEDOC hors de DocumentUrbaType','bloquant','§3.3, DocumentUrbaType',25,'standard',NULL),
('D05','code','DOC_URBA','ETAT hors de EtatDocumentType','majeur','§3.3, EtatDocumentType',25,'standard',NULL),
('D06','code','DOC_URBA','NOMPROC vide ou hors de ProcedureUrbaType (MC et MJ sont devenus MEC et MAJ en v2024)','majeur','§3.3, ProcedureUrbaType',26,'standard','Le renommage MC en MEC et MJ en MAJ date de la v2024 (suivi du document, page 4).'),
('D07','attribut','DOC_URBA','NOMREG vide alors que URLREG est vide','majeur','§3.2, table DOC_URBA, NOMREG',20,'standard',NULL),
('D08','attribut','DOC_URBA','NOMRAPP vide alors que URLRAPP est vide (attributs ajoutés en 2025)','majeur','§3.2, table DOC_URBA, NOMRAPP',20,'standard',NULL),
('D09','lien','DOC_URBA','URLPLAN pointe vers le règlement écrit et non vers le règlement graphique','mineur','§3.2, table DOC_URBA, URLPLAN',20,'interprétation','URLPLAN doit donner accès au règlement graphique rasterisé ou à une archive des plans.'),
('D10','structure','DOC_URBA_COM','DOC_URBA_COM sans commune, ou commune hors du référentiel des 49 communes','majeur','§3.2, table DOC_URBA_COM',20,'standard',NULL),
('D11','date','DOC_URBA','DATEREF vide ou mal formée','mineur','§3.2, table DOC_URBA, DATEREF',20,'standard',NULL),
('D12','code','DOC_URBA','TYPEREF hors de ReferentielSaisieType','mineur','§3.3, ReferentielSaisieType',25,'standard',NULL),
('Z01','géométrie','ZONE_URBA','Géométrie invalide (auto-intersection, anneau mal fermé)','bloquant','§4.2, cohérence logique',46,'standard',NULL),
('Z02','code','ZONE_URBA','TYPEZONE hors de la liste du standard (U, AUc, AUs, A, N)','bloquant','§3.3, ZoneUrbaType',26,'standard',NULL),
('Z03','attribut','ZONE_URBA','LIBELLE, IDURBA ou NOMFIC vide','bloquant','§3.2, table ZONE_URBA',21,'standard',NULL),
('Z04','topologie','ZONE_URBA','Chevauchement de plus de 1 m² entre deux zones','majeur','§4.1, cohérence topologique',42,'standard','Le zonage est une partition du territoire : pas de recouvrement.'),
('Z05','topologie','ZONE_URBA','Trou de plus de 1 m² à l''intérieur de l''emprise du PLUi','majeur','§4.1, cohérence topologique',42,'standard','Trou entièrement entouré de zones. Les écarts au bord de l''emprise sont traités par Z08.'),
('Z06','attribut','ZONE_URBA','LIB_IDZONE présent mais vide','majeur','§3.2 table ZONE_URBA et §5.2 identifiants',21,'standard','Attribut optionnel, valeur vide interdite. Forme attendue : <IDURBA>_ZO<compteur>, page 71.'),
('Z07','géométrie','ZONE_URBA','Multipolygone : le standard demande des polygones simples','majeur','§3.2, table ZONE_URBA, primitive graphique',21,'standard',NULL),
('Z08','topologie','ZONE_URBA','Lacune entre l''emprise du PLUi et la limite communale (à vérifier)','information','§4.1, cohérence topologique',42,'interprétation','Référence : limite communale du cadastre Etalab, ADMIN EXPRESS à défaut. Seuls les écarts de plus de 1 m² et de plus de 2 m de large sont gardés.'),
('Z09','attribut','ZONE_URBA','IDURBA de la zone différent de celui de DOC_URBA','bloquant','§3.2, table ZONE_URBA, IDURBA',21,'standard',NULL),
('Z10','date','ZONE_URBA','DATVALID mal formée ou postérieure à DATAPPRO','majeur','§3.2, table ZONE_URBA, DATVALID',21,'standard',NULL),
('Z11','nommage','ZONE_URBA','NOMFIC ne suit pas la convention <SIREN>_<DESIGNATION>_<DATAPPRO>.pdf','majeur','§4.3, dénomination des fichiers',51,'standard',NULL),
('Z12','nommage','ZONE_URBA','NOMFIC désigne le plan de zonage et non le règlement écrit','mineur','§3.2, table ZONE_URBA, NOMFIC',21,'interprétation','NOMFIC désigne le texte du règlement de la zone, à défaut le règlement.'),
('Z13','lien','ZONE_URBA','URLFIC n''est pas une adresse http ou https','mineur','§3.2, table ZONE_URBA, URLFIC',21,'standard',NULL),
('Z14','attribut','ZONE_URBA','LIBELLE de plus de 12 caractères ou LIBELONG de plus de 254','mineur','§3.2, table ZONE_URBA',21,'standard',NULL),
('Z15','attribut','ZONE_URBA','SYMBOLE ne suit pas la forme ZONE_<typezone>_NNN','mineur','§4.3, attribut SYMBOLE',48,'standard',NULL),
('Z16','code','ZONE_URBA','FORMDOMI hors de FormdomiType','majeur','§3.3, FormdomiType',27,'standard',NULL),
('P01','géométrie','PRESCRIPTION','Géométrie invalide','bloquant','§4.2, cohérence logique',46,'standard',NULL),
('P02','code','PRESCRIPTION','Couple TYPEPSC et STYPEPSC hors de PrescriptionUrbaType','bloquant','§3.3, PrescriptionUrbaType',30,'standard',NULL),
('P03','code','PRESCRIPTION','Géométrie non autorisée pour ce code (S, L ou P)','majeur','§3.3, PrescriptionUrbaType, géométries autorisées',30,'standard','Les géométries autorisées sont précisées depuis la révision 2025.'),
('P04','attribut','PRESCRIPTION','LIBELLE ou IDURBA vide','bloquant','§3.2, table PRESCRIPTION',22,'standard',NULL),
('P05','attribut','PRESCRIPTION','TYPEPSC ou STYPEPSC vide','bloquant','§3.2, table PRESCRIPTION',22,'standard',NULL),
('P06','attribut','PRESCRIPTION','LIB_IDPSC présent mais vide','majeur','§3.2 table PRESCRIPTION et §5.2 identifiants',22,'standard',NULL),
('P07','géométrie','PRESCRIPTION','Multigéométrie : le standard demande des objets simples','majeur','§3.2, table PRESCRIPTION, primitive graphique',22,'standard',NULL),
('P08','attribut','PRESCRIPTION','TXT de plus de 10 caractères','mineur','§3.2, table PRESCRIPTION, TXT',22,'standard',NULL),
('P09','date','PRESCRIPTION','DATVALID mal formée ou postérieure à DATAPPRO','majeur','§3.2, table PRESCRIPTION, DATVALID',22,'standard',NULL),
('P10','attribut','PRESCRIPTION','NOMFIC vide pour une pièce écrite territorialisée (97-00)','majeur','§3.2, table PRESCRIPTION, NOMFIC',22,'standard',NULL),
('P11','nommage','PRESCRIPTION','NOMFIC renseigné mais hors convention de nommage','mineur','§4.3, dénomination des fichiers',51,'standard',NULL),
('P12','lien','PRESCRIPTION','URLFIC n''est pas une adresse http ou https','mineur','§3.2, table PRESCRIPTION, URLFIC',22,'standard',NULL),
('P13','géométrie','PRESCRIPTION','Prescription hors de l''emprise du document','majeur','§4.1, saisie des données',42,'standard','Tous les objets doivent être coupés aux limites du document.'),
('I01','géométrie','INFORMATION','Géométrie invalide','bloquant','§4.2, cohérence logique',46,'standard',NULL),
('I02','code','INFORMATION','Couple TYPEINF et STYPEINF hors de InformationUrbaType','bloquant','§3.3, InformationUrbaType',37,'standard',NULL),
('I03','code','INFORMATION','Géométrie non autorisée pour ce code','majeur','§3.3, InformationUrbaType, géométries autorisées',37,'standard',NULL),
('I04','attribut','INFORMATION','LIBELLE ou IDURBA vide','bloquant','§3.2, table INFORMATION',23,'standard',NULL),
('L01','lien','PIECES_ECRITES','Lien vers une pièce écrite inaccessible (réponse HTTP autre que 200)','mineur','§3.2, attributs URLFIC et URLREG',21,'interprétation','Vérifié par requête HTTP, une fois par adresse distincte.'),
('S01','structure','TOUTES','Attribut du standard nul sur tous les objets d''une couche','majeur','§4.2, exhaustivité des attributs',45,'standard','Tous les attributs doivent être présents, sauf les identifiants optionnels du §5.2.');

-- Les anomalies d'une règle retirée du catalogue tombent avec elle.
DELETE FROM planif.anomalie WHERE regle NOT IN (SELECT code FROM _regle);
DELETE FROM planif.regle WHERE code NOT IN (SELECT code FROM _regle);
INSERT INTO planif.regle SELECT * FROM _regle
ON CONFLICT (code) DO UPDATE SET famille = EXCLUDED.famille, objet = EXCLUDED.objet, libelle = EXCLUDED.libelle,
    gravite = EXCLUDED.gravite, reference = EXCLUDED.reference, page = EXCLUDED.page,
    origine = EXCLUDED.origine, explication = EXCLUDED.explication;
DROP TABLE _regle;
