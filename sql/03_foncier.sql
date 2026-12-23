-- Parcelles du cadastre Etalab. L'identifiant idu (14 caractères) sert de clé
-- commune avec DVF et le géocodeur de la Géoplateforme.
CREATE TABLE IF NOT EXISTS foncier.parcelle (
    idu        char(14) PRIMARY KEY,
    insee      char(5) NOT NULL,
    prefixe    char(3),
    section    text,
    numero     text,
    contenance integer,
    maj        date,
    geom       geometry(MultiPolygon, 2154) NOT NULL
);
CREATE INDEX IF NOT EXISTS parcelle_geom_idx ON foncier.parcelle USING gist (geom);
CREATE INDEX IF NOT EXISTS parcelle_insee_idx ON foncier.parcelle (insee);
CREATE INDEX IF NOT EXISTS parcelle_ref_idx ON foncier.parcelle (insee, section, numero);

-- Part de chaque zone dans la parcelle, précalculée : la fiche doit répondre en moins d'une seconde.
CREATE TABLE IF NOT EXISTS foncier.parcelle_zone (
    idu        char(14) NOT NULL,
    zone_gid   bigint NOT NULL,
    surface_m2 double precision NOT NULL,
    part       double precision NOT NULL,
    PRIMARY KEY (idu, zone_gid)
);
