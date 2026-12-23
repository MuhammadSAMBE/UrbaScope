-- Schémas et tables de référence. Script relançable : aucune donnée n'est effacée.
CREATE SCHEMA IF NOT EXISTS ref;
CREATE SCHEMA IF NOT EXISTS planif;
CREATE SCHEMA IF NOT EXISTS foncier;
CREATE SCHEMA IF NOT EXISTS ads;
CREATE SCHEMA IF NOT EXISTS obs;
CREATE SCHEMA IF NOT EXISTS edition;
CREATE SCHEMA IF NOT EXISTS diffusion;

-- Une ligne par source téléchargée : sert au pied de carte et au catalogue.
CREATE TABLE IF NOT EXISTS ref.source (
    source_id           text PRIMARY KEY,
    theme               text NOT NULL,
    nom                 text NOT NULL,
    producteur          text NOT NULL,
    url                 text NOT NULL,
    licence             text NOT NULL,
    version             text,
    date_version        date,
    date_telechargement timestamptz,
    format              text,
    taille_octets       bigint,
    nb_objets           integer,
    remarque            text
);

-- Journal des chargements : permet de relancer sans doublon et de tracer les erreurs.
CREATE TABLE IF NOT EXISTS ref.journal (
    id        bigserial PRIMARY KEY,
    source_id text NOT NULL,
    debut     timestamptz NOT NULL DEFAULT now(),
    fin       timestamptz,
    statut    text NOT NULL DEFAULT 'en cours' CHECK (statut IN ('en cours', 'succès', 'échec')),
    lignes    integer,
    message   text
);

CREATE TABLE IF NOT EXISTS ref.commune (
    insee  char(5) PRIMARY KEY,
    nom    text NOT NULL,
    pilote boolean NOT NULL DEFAULT false,
    geom   geometry(MultiPolygon, 2154) NOT NULL
);
CREATE INDEX IF NOT EXISTS commune_geom_idx ON ref.commune USING gist (geom);

-- Listes de codes CNIG par version du standard, extraites des PDF officiels.
CREATE TABLE IF NOT EXISTS ref.cnig_code (
    standard   text NOT NULL,
    liste      text NOT NULL,
    code       text NOT NULL,
    sous_code  text NOT NULL DEFAULT '',
    libelle    text NOT NULL,
    geometries text,
    page       integer,
    PRIMARY KEY (standard, liste, code, sous_code)
);
-- Limite communale du cadastre (Etalab). Sert de référence au contrôle Z08 quand le
-- document est saisi sur le PCI : ADMIN EXPRESS s'en écarte de plusieurs mètres.
CREATE TABLE IF NOT EXISTS ref.commune_cadastre (
    insee char(5) PRIMARY KEY,
    geom  geometry(MultiPolygon, 2154) NOT NULL
);
CREATE INDEX IF NOT EXISTS commune_cadastre_geom_idx ON ref.commune_cadastre USING gist (geom);

-- ProcedureUrbaType : vrai quand le code doit être suivi du numéro de procédure (MS2).
ALTER TABLE ref.cnig_code ADD COLUMN IF NOT EXISTS numero boolean;
