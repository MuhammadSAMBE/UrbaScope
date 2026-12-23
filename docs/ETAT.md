# État du projet

Mis à jour le 23/12/2026.

## Fait

- Vérification du poste : Docker 29.9.3 (7,75 Go alloués, arm64), Git 2.56.1, Node 22.20.0, Apple M4, 16 Go.
- Vérification en ligne des sources : `docs/sources.md`.
- Standard cible confirmé : CNIG PLU v2024 rev. 2025-06.
- PLUi du 15/09/2026 accessible par WFS. Archive ZIP non vérifiée (GPU en maintenance).
- Images Docker : `urbascope-db` (PostGIS 3.5.3, pgRouting 4.0.3), `urbascope-python` (Python 3.14, GDAL 3.13.4).

## En cours

- Espace 1, explorateur PLUi.

## Bloqué

- Archive ZIP CNIG du PLUi et version du 05/03/2026 : site du GPU en maintenance le 23/12/2026.

## Prochaine action

- Charger communes, zonage, prescriptions et parcelles du pilote, puis faire l'API de la fiche parcelle.
