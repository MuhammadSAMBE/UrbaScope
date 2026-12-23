# État du projet

Mis à jour le 23/12/2026, fin de l'espace 3.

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

### Espace 2, contrôle CNIG : terminé

Ce qui marche, sur les 49 communes :
- 47 règles (document, zonage, prescriptions, informations, structure, liens), chacune liée à sa page du standard v2024 rev. 2025-06.
- Contrôle du PLUi : 27 915 anomalies, dont 0 bloquante. Trois règles systématiques (Z06, Z12, P06).
- Carte des anomalies liée à la liste (survol, centrage), filtres par gravité, règle et commune, lien partagé.
- Exports CSV et GeoPackage filtrés (mode complet), CSV filtré et GeoPackage complet (démo).
- Migration vers la v2024 rev. 2025-06 : 15 correspondances, journal objet par objet, 3 730 anomalies après migration. Curseur avant et après.
- Jeu de test : jeu propre sans anomalie, jeu d'erreurs avec une anomalie par règle.

Tests lancés : 87 tests pytest, dont 34 sur les objets visés du jeu de test, 7 sur la migration et 11 sur l'API. Plus 2 tests SQL, 5 tests Vitest et 7 parcours Playwright en mode complet et en démo.
Mesures : contrôle complet du PLUi en 105 s, jeu de test en 0,7 s, tuile d'anomalies au zoom 10 en 55 Ko.

Limites : contrôle sur le flux WFS et non sur l'archive ; comparaison chiffrée avec ignf/validator non faite (GPU en maintenance) ; code 56-00 absent des tables ; couches d'information vides dans le flux.

Trois points à savoir expliquer :
1. Pourquoi Z08 compare au cadastre, et pourquoi les vides entre communes sont comblés (652 écarts, puis 18).
2. La différence entre un attribut nul et une chaîne vide dans le flux WFS (S01 contre Z06).
3. Pourquoi la migration laisse 3 730 anomalies au lieu d'inventer les valeurs manquantes.

### Espace 3, foncier : terminé

Ce qui marche, sur les 49 communes :
- Prix DVF 2021 à 2025 : 33 964 mutations retenues sur 47 440, dédoublonnées, avec le motif de chaque exclusion.
- Médianes par commune, type de zone, zone et année, groupes d'au moins 5 ventes. Carte en quintiles, secret hachuré, courbe annuelle liée au tableau et à la carte.
- Potentiel à vérifier : 7 049 parcelles et 1 305 ha avec les seuils par défaut. Six curseurs ou listes, douze critères d'exclusion ou de vigilance, lien partagé.
- Comparaison de deux secteurs dessinés : zonage, bâti, potentiel, prix médians (prix, zonage et bâti en mode complet seulement).
- Démo : prix, potentiel et comptage par secteur calculés dans le navigateur.

Tests lancés : 109 tests pytest dont 22 sur le foncier, 3 tests SQL, 14 tests Vitest, 10 parcours Playwright en mode complet et en démo.
Mesures : potentiel en 0,07 s, prix en 0,006 s, secteur de 10 km² en 0,5 s, tuile de candidats au zoom 14 en 37 Ko et 4 ms.

Limites : parcelle et non unité foncière ; espaces communs de copropriété en partie retenus ; règlement de zone non lu ; dessin des secteurs à la souris seulement (écart RGAA).

Trois points à savoir expliquer :
1. Pourquoi le seuil des 5 ventes est appliqué dans la base, et l'arrondi des secteurs.
2. Le choix des seuils : 400 m² sourcé, les autres hypothèses réglables.
3. Pourquoi 18-05 et PM1 ne colorent pas la carte : ils couvrent presque tout le territoire.

## En cours

- Espace 4, droit des sols.

## Bloqué

- Archive ZIP CNIG du PLUi et version du 05/03/2026 : site du GPU en maintenance (HTTP 503) le 23/12/2026, à 19 h 17, 21 h 30 et 22 h 25. Bloque aussi le modèle cnig_PLUi_2024 du validateur.

## Prochaine action

- Espace 4 : charger Sitadel, mesurer la précision de localisation, puis générer les dossiers ADS fictifs.
- Revenir au GPU (archive ZIP, version du 05/03/2026, modèle cnig_PLUi_2024 du validateur) pour la comparaison avec ignf/validator.
