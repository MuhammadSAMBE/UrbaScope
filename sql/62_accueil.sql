-- Chiffres de la page d'accueil, recalculés à chaque chargement. Aucun chiffre n'est écrit à la main dans l'interface.
CREATE OR REPLACE VIEW diffusion.chiffres_cles AS
SELECT (SELECT count(*) FROM foncier.parcelle) AS parcelles,
       (SELECT count(DISTINCT insee) FROM foncier.parcelle) AS communes,
       (SELECT count(*) FROM planif.zone_urba) AS zones,
       (SELECT count(*) FROM planif.prescription_surf) + (SELECT count(*) FROM planif.prescription_lin)
         + (SELECT count(*) FROM planif.prescription_pct) AS prescriptions,
       (SELECT count(*) FROM diffusion.evolution_commune WHERE change_regle) AS parcelles_regle_modifiee,
       (SELECT count(DISTINCT insee) FROM diffusion.evolution_commune WHERE change_regle) AS communes_regle_modifiee,
       (SELECT avant FROM diffusion.evolution_versions) AS version_avant,
       (SELECT apres FROM diffusion.evolution_versions) AS version_apres;

GRANT SELECT ON diffusion.chiffres_cles TO urba_lecteur;
