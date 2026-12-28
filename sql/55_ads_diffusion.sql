-- Dossiers fictifs diffusés. Les dossiers sont inventés : la parcelle seule est réelle.
DROP VIEW IF EXISTS diffusion.ads_dossier, diffusion.ads_evenement, diffusion.ads_consultation CASCADE;
CREATE VIEW diffusion.ads_dossier AS
SELECT d.id, d.numero, d.fictif, d.type_dau, d.idu::text AS idu, d.insee::text AS insee, c.nom AS commune, d.objet,
       d.surface_plancher, d.nb_logements, d.date_depot, d.date_complet, d.delai_mois, d.majoration_mois, d.motif_majoration,
       d.date_limite, d.statut, d.decision, d.date_decision, d.date_reference,
       -- Jours restants avant la date limite, à la date de génération des dossiers.
       CASE WHEN d.statut IN ('en instruction', 'en consultation') THEN d.date_limite - d.date_reference END AS jours_restants,
       ST_Transform(ST_PointOnSurface(p.geom), 4326) AS geom
FROM ads.dossier d JOIN foncier.parcelle p ON p.idu = d.idu LEFT JOIN ref.commune c ON c.insee = d.insee;
CREATE VIEW diffusion.ads_evenement AS SELECT id, dossier_id, date_evenement, etape, libelle FROM ads.evenement;
CREATE VIEW diffusion.ads_consultation AS SELECT dossier_id, service, motif, date_envoi, date_avis, avis FROM ads.consultation;
GRANT SELECT ON diffusion.ads_dossier, diffusion.ads_evenement, diffusion.ads_consultation TO urba_lecteur;
