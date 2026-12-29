-- Bloc A : prescriptions avec leur effet, leur code CNIG et leur page du règlement, pour la fiche parcelle.
CREATE OR REPLACE VIEW diffusion.prescription_droit AS
SELECT x.geom_type, x.gid, x.libelle, x.txt, x.typepsc, x.stypepsc,
       coalesce(e.effet, 'informe') AS effet,
       -- Un type absent de la table d'effets reste « informe » : on ne lui prête aucun effet.
       e.effet IS NULL AS effet_inconnu,
       e.resume, e.section,
       c.libelle AS libelle_cnig, c.page AS page_cnig,
       r.document, coalesce(r.url, x.urlfic) AS url, r.page, coalesce(r.methode, 'non trouvée') AS methode,
       x.geom
FROM diffusion.prescription_l93 x
LEFT JOIN ref.prescription_effet e ON e.typepsc = x.typepsc AND e.stypepsc = x.stypepsc
LEFT JOIN ref.cnig_code c ON c.standard = '2024-2025-06' AND c.liste = 'typepsc'
                         AND c.code = x.typepsc AND c.sous_code = x.stypepsc
LEFT JOIN planif.prescription_regle r ON r.gid = x.gid
     AND r.couche = CASE x.geom_type WHEN 's' THEN 'surf' WHEN 'l' THEN 'lin' ELSE 'pct' END;

GRANT SELECT ON diffusion.prescription_droit TO urba_lecteur;
GRANT SELECT ON ref.prescription_effet TO urba_lecteur;

CREATE OR REPLACE VIEW diffusion.zone_logement AS SELECT * FROM ref.zone_logement;
GRANT SELECT ON diffusion.zone_logement TO urba_lecteur;
