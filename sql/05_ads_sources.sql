-- Espace 4 : autorisations d'urbanisme de Sitadel (SDES).
-- Ni demandeur, ni numéro de dossier, ni adresse ne sont chargés : la note du SDES les classe
-- comme données personnelles ou indirectement identifiantes. La référence cadastrale sert
-- seulement à localiser, puis n'est jamais diffusée.
CREATE TABLE IF NOT EXISTS ads.sitadel (
    id bigserial PRIMARY KEY,
    fichier text NOT NULL CHECK (fichier IN ('logements', 'locaux', 'amenager', 'demolir')),
    insee char(5) NOT NULL,
    type_dau text NOT NULL,
    etat smallint,
    date_autorisation date,
    date_chantier date,
    date_achevement date,
    an_depot smallint,
    section text,
    numero text,
    nature_projet smallint,
    destination smallint,
    nb_lgt int,
    nb_lgt_ind int,
    nb_lgt_col int,
    surf_hab_creee numeric,
    surf_loc_creee numeric,
    superficie_terrain numeric,
    zone_op smallint,
    idu char(14),
    precision text CHECK (precision IN ('parcelle', 'section', 'commune')),
    geom geometry(Point, 2154)
);
CREATE INDEX IF NOT EXISTS sitadel_geom_idx ON ads.sitadel USING gist (geom);
CREATE INDEX IF NOT EXISTS sitadel_insee_idx ON ads.sitadel (insee, fichier);
