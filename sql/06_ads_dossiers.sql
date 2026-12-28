-- Dossiers d'instruction FICTIFS. Aucun demandeur, aucune personne : seuls la parcelle et le projet
-- sont décrits, et la parcelle réelle sert de support à un projet inventé.
CREATE TABLE IF NOT EXISTS ads.dossier (
    id serial PRIMARY KEY,
    numero text NOT NULL UNIQUE,
    fictif boolean NOT NULL DEFAULT true CHECK (fictif),
    type_dau text NOT NULL CHECK (type_dau IN ('PCMI', 'PC', 'DP', 'PA', 'PD')),
    idu char(14) NOT NULL,
    insee char(5) NOT NULL,
    objet text NOT NULL,
    surface_plancher int,
    nb_logements int,
    date_depot date NOT NULL,
    date_complet date,
    delai_mois smallint NOT NULL,
    majoration_mois smallint NOT NULL DEFAULT 0,
    motif_majoration text,
    date_limite date,
    statut text NOT NULL CHECK (statut IN ('déposé', 'incomplet', 'en instruction', 'en consultation', 'décidé')),
    decision text CHECK (decision IN ('accord', 'accord avec prescriptions', 'refus', 'accord tacite')),
    date_decision date,
    date_reference date NOT NULL
);
CREATE INDEX IF NOT EXISTS dossier_insee_idx ON ads.dossier (insee, statut);

CREATE TABLE IF NOT EXISTS ads.evenement (
    id serial PRIMARY KEY,
    dossier_id int NOT NULL REFERENCES ads.dossier ON DELETE CASCADE,
    date_evenement date NOT NULL,
    etape text NOT NULL CHECK (etape IN ('dépôt', 'demande de pièces', 'pièces reçues', 'dossier complet', 'consultation', 'avis', 'décision')),
    libelle text NOT NULL
);
CREATE INDEX IF NOT EXISTS evenement_dossier_idx ON ads.evenement (dossier_id, date_evenement);

CREATE TABLE IF NOT EXISTS ads.consultation (
    id serial PRIMARY KEY,
    dossier_id int NOT NULL REFERENCES ads.dossier ON DELETE CASCADE,
    service text NOT NULL,
    motif text NOT NULL,
    date_envoi date NOT NULL,
    date_avis date,
    avis text CHECK (avis IN ('favorable', 'favorable avec prescriptions', 'défavorable'))
);
