-- Rapport de migration exposé à l'API : table de correspondance, journal et comparaison avant et après.

DROP VIEW IF EXISTS diffusion.migration_regle, diffusion.migration_bilan, diffusion.migration_comparaison,
    diffusion.migration_journal CASCADE;

CREATE VIEW diffusion.migration_regle AS SELECT * FROM planif.migration_regle;

CREATE VIEW diffusion.migration_bilan AS
SELECT j.cible, j.regle, r.objet, r.source, r.cible AS attribut_cible, r.traitement, r.page, r.explication,
       count(*) AS nb, count(DISTINCT j.gid) AS nb_objets
FROM planif.migration_journal j JOIN planif.migration_regle r ON r.code = j.regle
GROUP BY j.cible, j.regle, r.objet, r.source, r.cible, r.traitement, r.page, r.explication;

CREATE VIEW diffusion.migration_journal AS
SELECT j.id, j.cible, j.regle, r.traitement, j.couche, j.gid, j.avant, j.apres, j.proposition
FROM planif.migration_journal j JOIN planif.migration_regle r ON r.code = j.regle;

-- Comparaison du contrôle : jeu « plui » avant, jeu « migration » après.
CREATE VIEW diffusion.migration_comparaison AS
SELECT r.code AS regle, r.gravite, r.libelle, r.page,
       coalesce(a.nb, 0) AS avant, coalesce(b.nb, 0) AS apres
FROM planif.regle r
LEFT JOIN (SELECT regle, sum(nb)::bigint AS nb FROM planif.controle_bilan WHERE jeu = 'plui' GROUP BY regle) a ON a.regle = r.code
LEFT JOIN (SELECT regle, sum(nb)::bigint AS nb FROM planif.controle_bilan WHERE jeu = 'migration' GROUP BY regle) b ON b.regle = r.code
WHERE coalesce(a.nb, 0) + coalesce(b.nb, 0) > 0;

GRANT SELECT ON diffusion.migration_regle, diffusion.migration_bilan, diffusion.migration_journal,
    diffusion.migration_comparaison TO urba_lecteur;

-- Nombre d'anomalies par zone avant et après migration, pour le curseur de comparaison.
-- Les anomalies sans objet (trous, écarts) ne comptent pas : elles ne portent sur aucune zone.
DROP MATERIALIZED VIEW IF EXISTS diffusion.zone_controle;
CREATE MATERIALIZED VIEW diffusion.zone_controle AS
SELECT z.gid, z.libelle, z.typezone, z.insee,
       coalesce(a.nb_plui, 0)::int AS nb_plui, coalesce(a.nb_migration, 0)::int AS nb_migration,
       coalesce(a.regles_plui, '') AS regles_plui, coalesce(a.regles_migration, '') AS regles_migration, z.geom
FROM diffusion.zone_urba z
LEFT JOIN (
    SELECT gid,
           count(*) FILTER (WHERE jeu = 'plui') AS nb_plui,
           count(*) FILTER (WHERE jeu = 'migration') AS nb_migration,
           string_agg(DISTINCT regle, ' ') FILTER (WHERE jeu = 'plui') AS regles_plui,
           string_agg(DISTINCT regle, ' ') FILTER (WHERE jeu = 'migration') AS regles_migration
    FROM planif.anomalie WHERE couche = 'ZONE_URBA' AND gid IS NOT NULL AND jeu IN ('plui', 'migration')
    GROUP BY gid) a ON a.gid = z.gid;
CREATE UNIQUE INDEX ON diffusion.zone_controle (gid);
CREATE INDEX ON diffusion.zone_controle USING gist (geom);
GRANT SELECT ON diffusion.zone_controle TO urba_lecteur;
