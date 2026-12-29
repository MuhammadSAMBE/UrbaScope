-- Droit de préemption : délibérations de la notice 5A et tracés numérisés de l'atlas 5B du PLUi.
-- Les couches info_* du flux du GPU sont vides pour ce PLUi : ce vide ne prouve pas l'absence de DPU.

-- Lignes de la notice 5A, recopiées avec la page lue. Le secteur reste vide quand la notice n'en donne pas.
CREATE TABLE IF NOT EXISTS foncier.preemption_deliberation (
    id serial PRIMARY KEY,
    type text NOT NULL CHECK (type IN ('DPU', 'DPUR', 'ZAD')),
    insee char(5),              -- vide pour « Toutes » les communes
    secteur text NOT NULL,
    dates text NOT NULL,        -- dates d'approbation telles qu'écrites dans la notice
    page smallint NOT NULL,
    source_id text NOT NULL
);

-- Calage de chaque planche de l'atlas : coin haut gauche du cadre intérieur et taille du pixel.
CREATE TABLE IF NOT EXISTS foncier.preemption_planche (
    planche text PRIMARY KEY,
    page smallint NOT NULL,
    statut text NOT NULL CHECK (statut IN ('calée', 'non calée')),
    motif text,
    echelle_m_px double precision,
    carreaux_mesures integer,
    erreur_mediane_m double precision,
    erreur_p90_m double precision,
    erreur_max_m double precision,
    score_bati double precision,
    geom geometry(Polygon, 2154) NOT NULL
);

-- Tracés lus sur les planches calées, avant fusion. Une planche déborde sur ses voisines de 60 pixels :
-- la fusion se fait sur le cadre intérieur seulement.
CREATE TABLE IF NOT EXISTS foncier.preemption_trace (
    id serial PRIMARY KEY,
    planche text NOT NULL REFERENCES foncier.preemption_planche ON DELETE CASCADE,
    type text NOT NULL CHECK (type IN ('dpu', 'dpur', 'zad')),
    geom geometry(Polygon, 2154) NOT NULL
);
CREATE INDEX IF NOT EXISTS preemption_trace_geom_idx ON foncier.preemption_trace USING gist (geom);
