-- Sources de l'espace 3 : ventes DVF, bâtiments BD TOPO, emprises à exclure, pente.

-- Lignes DVF telles que publiées, sans l'adresse : les agrégats n'en ont pas besoin.
-- Une mutation compte souvent plusieurs lignes (lots, parcelles, natures de culture).
CREATE TABLE IF NOT EXISTS foncier.dvf_ligne (
    id_mutation        text NOT NULL,
    date_mutation      date NOT NULL,
    numero_disposition text,
    nature_mutation    text,
    valeur_fonciere    numeric,
    insee              char(5) NOT NULL,
    id_parcelle        text,
    nombre_lots        integer,
    lot1_numero        text,
    code_type_local    text,
    type_local         text,
    surface_reelle_bati numeric,
    nombre_pieces_principales integer,
    code_nature_culture text,
    surface_terrain    numeric,
    geom               geometry(Point, 2154)
);
CREATE INDEX IF NOT EXISTS dvf_ligne_mutation_idx ON foncier.dvf_ligne (id_mutation);
CREATE INDEX IF NOT EXISTS dvf_ligne_parcelle_idx ON foncier.dvf_ligne (id_parcelle);

CREATE TABLE IF NOT EXISTS foncier.batiment (
    cleabs     text PRIMARY KEY,
    nature     text,
    usage_1    text,
    usage_2    text,
    hauteur    double precision,
    nb_etages  integer,
    altitude_min_sol double precision,
    altitude_max_toit double precision,
    date_apparition date,
    geom       geometry(MultiPolygon, 2154) NOT NULL
);
CREATE INDEX IF NOT EXISTS batiment_geom_idx ON foncier.batiment USING gist (geom);

-- Emprises où une parcelle libre n'est pas un potentiel : parc, parking, équipement, cimetière.
CREATE TABLE IF NOT EXISTS foncier.emprise_exclue (
    id        bigserial PRIMARY KEY,
    categorie text NOT NULL,
    nature    text,
    source_id text NOT NULL,
    geom      geometry(MultiPolygon, 2154) NOT NULL
);
CREATE INDEX IF NOT EXISTS emprise_exclue_geom_idx ON foncier.emprise_exclue USING gist (geom);

-- Pente moyenne par parcelle, calculée sur le RGE ALTI.
CREATE TABLE IF NOT EXISTS foncier.parcelle_pente (
    idu       char(14) PRIMARY KEY,
    pente_pct real,
    nb_pixels integer
);
