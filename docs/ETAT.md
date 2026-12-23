# État du projet

Mis à jour le 23/12/2026.

## Fait

- Vérification du poste : Docker 29.9.3 (7,75 Go alloués, arm64), Git 2.56.1, Node 22.20.0, Apple M4, 16 Go.
- Vérification en ligne des sources : `docs/sources.md`.
- Standard cible confirmé : CNIG PLU v2024 rev. 2025-06.
- Images Docker : `urbascope-db` (PostGIS 3.5.3, pgRouting 4.0.3), `urbascope-python` (Python 3.14, GDAL 3.13.4).

### Espace 1, explorateur PLUi : terminé

Ce qui marche, sur les 49 communes :
- Recherche par adresse (géocodeur de la Géoplateforme), commune ou référence cadastrale.
- Zonage, prescriptions, servitudes, parcelles. Légende, filtres par type de zone et commune, opacité, deux palettes.
- Fiche parcelle : zones et parts de surface, prescriptions, servitudes, liens vers le règlement, sources, mention légale.
- Export PDF de la fiche. Lien partagé qui garde la vue, les couches, les filtres et la parcelle.
- Démo statique : même parcours, sans clic sous le zoom 15.

Tests lancés : 19 tests pytest (API, droits du rôle lecteur, chargement, style), 4 tests Vitest (état de l'URL), 3 parcours Playwright en mode complet et en démo.
Mesures : fiche en 0,18 à 0,33 s, première carte en 0,9 à 1,6 s.

Limites : flux WFS sans objet d'information ; servitudes limitées à celles publiées sur le GPU ; liens `urlfic` non vérifiés.

Trois points à savoir expliquer :
1. Pourquoi les parts de zones sont précalculées, et le seuil de 0,5 m².
2. Le rôle `urba_lecteur` et le schéma `diffusion` : l'API ne voit pas les tables sources.
3. Le découpage des servitudes par `ST_Subdivide`, qui fait passer le croisement de plus de 5 min à 10 s.

## En cours

- Espace 2, contrôle qualité CNIG.

## Bloqué

- Archive ZIP CNIG du PLUi et version du 05/03/2026 : site du GPU en maintenance (HTTP 503) le 23/12/2026, à 19 h 17 et 21 h 30.

## Prochaine action

- Écrire le catalogue des règles CNIG avec la page du standard, puis les contrôles SQL Z01 à Z06.
