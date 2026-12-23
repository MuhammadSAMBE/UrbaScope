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
