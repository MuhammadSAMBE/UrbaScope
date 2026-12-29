# État du projet

Mis à jour le 28/12/2026, début du volet droit de l'urbanisme.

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

### Espace 4, droit des sols : terminé

Ce qui marche, sur les 49 communes :
- Sitadel, millésime 2026-11 : 8 834 autorisations de 2013 à octobre 2026, sans demandeur, numéro ni adresse.
- Précision mesurée : logements à la parcelle 52,7 %, à la section 42,1 %, à la commune 5,2 %.
- Carte en carreaux de 200 m, curseur d'année, lecture animée (coupée si le système limite les animations), cumul, histogramme lié.
- 400 dossiers d'instruction fictifs : statuts, délais R423-23 et R423-24, consultations tirées des servitudes, 20 alertes de délai.
- Fiche de renseignements : zonage, alertes de servitude et de prescription, délais majorés aux abords d'un monument.
- Démo : les mêmes vues, depuis 2,2 Mo de JSON.

Tests lancés : 133 tests pytest dont 23 sur le droit des sols, 4 fichiers de tests SQL, 18 tests Vitest, 13 parcours Playwright en mode complet et en démo.
Mesures : carreaux de logements en 0,06 s (660 Ko), liste des dossiers en 0,02 s, fiche de renseignements en 0,22 s.

Corrections faites en passant : la carte attend le style et non toutes les tuiles du fond ; les réponses lentes d'un filtre précédent sont ignorées (contrôle, foncier, droit des sols) ; un chargement interrompu est clos en échec au chargement suivant.

Limites : Sitadel ne donne ni refus ni dossiers en cours ; 2026 incomplet ; dossiers fictifs non modifiables tant que les rôles de l'espace 6 manquent ; jours restants comptés au 23/12/2026.

Trois points à savoir expliquer :
1. Pourquoi la moitié des logements ne retrouve pas sa parcelle : la division après le dépôt.
2. Le calcul de la date limite : dossier complet, délai de droit commun, majoration AC1 ou AC4.
3. Ce qui est réel et ce qui est fictif : parcelles, servitudes et règles réelles ; dossiers inventés et marqués d'un X.

### Espace 5, sobriété foncière : terminé

Ce qui marche, sur les 49 communes :
- Consommation d'espaces du Cerema 2011 à 2025 : 455,1 ha, dont 71 % pour l'habitat. Barres par année et destination, carte, tableau liés.
- Trajectoire indicative 2021-2031 : métropole à 64 % de son enveloppe après 4 ans sur 10 ; 8 communes à 100 % ou plus.
- Recensements 2012 et 2023 : +10 634 habitants, +26 592 logements dont +7 733 vacants ; m² d'habitat par logement supplémentaire ; logements autorisés Sitadel.
- Textes de loi vérifiés le 28/12/2026, avec la page lue pour chacun.
- Démo : les mêmes vues depuis 0,3 Mo de JSON.

Tests lancés : 142 tests pytest dont 9 sur la sobriété, 5 fichiers de tests SQL, 21 tests Vitest, 16 parcours Playwright en mode complet et en démo.

Corrections faites en passant : motif du code INSEE (la Corse s'écrit 2A ou 2B en tête) dans toutes les routes.

Limites : enveloppe du SRADDET et du SCoT non chargée ; textes lus hors Légifrance ; unité du fichier contraire au dictionnaire, contrôlée par un test.

Trois points à savoir expliquer :
1. Pourquoi les surfaces sont en m² malgré le dictionnaire, et le test qui le prouve.
2. Pourquoi la trajectoire est indicative : la répartition passe par le SRADDET et le SCoT.
3. Pourquoi Grenoble consomme peu d'espace NAF tout en gagnant 8 775 logements : la mesure ignore le renouvellement urbain.

## En cours

Volet droit de l'urbanisme, demandé le 28/12/2026 (section 14 du cahier des charges). Question : que peut-on faire sur la parcelle, qu'est-ce qui l'empêche, qu'est-ce qui a changé ?

1. Fait. GPU : 16 versions listées ; archives de mars, juillet et septembre 2026 disponibles et différentes.
2. Fait. Bloc A, règles du PLUi : effet, code CNIG, page du règlement, article 1.1 des zones. 49 communes.
3. Fait. Bloc B, servitudes : actes, gestionnaires, annexe 1A1 (28 catégories), catégories absentes par commune. 49 communes.
4. Fait. Bloc C, préemption : 219 planches calées sur 242 ; DPU par le zonage, DPUR et ZAD par l'atlas. 49 communes.
   Reste : couche des périmètres sur la carte (avec la démo).
5. Fait. Bloc D : PPRT par zone, enveloppe des PPRN, argiles, SIS, séisme, radon ; taxe d'aménagement avec exemple. 49 communes.
   Bloqué : zonage des PPRN de l'Isère (WFS « Unauthorized »). L'avis reste « à vérifier » dans l'enveloppe.
6. Fait. Bloc E : formalité des cinq projets, ABF signalé, autorisations Sitadel autour de la parcelle. 49 communes.
   Limite : articles cités par service-public.gouv.fr et le tome 1.3, non relus sur Légifrance (403).
7. Fait. Bloc F : PLUi du 05/03/2026 et du 15/09/2026 comparés par parcelle, seuil de 1 m², liste par commune. 49 communes.
8. Fait. Fiche parcelle : avis en tête, blocs A à F, export PDF. Contrôle de 15 parcelles contre l'API Carto GPU : aucun écart.
   Démo : fiches des 3 communes pilotes, par section cadastrale. Tests de bout en bout (Playwright).
   Corrigé : l'étape « derives » n'appliquait pas les fichiers 60 et plus, et supprimait les vues du contrôle.
9. Publication (29/12/2026) : intégration continue vérifiée sur copie propre, README avec captures, aucun secret ni donnée personnelle
   dans les 43 commits (gitleaks), dépôt public, démo sur GitHub Pages : https://muhammadsambe.github.io/UrbaScope/
   Corrigé avant publication : écarts de calage NaN sur 2 planches non calées (JSON invalide), dates ISO dans la démo.

Chaque bloc : 3 communes pilotes, puis les 49. Captures ordinateur et téléphone après chaque bloc.

## En attente

- Espace 6, édition en ligne, mis en attente le 28/12/2026. Reprise après la publication, puis espaces 7 à 11.

## Bloqué

- Archive ZIP CNIG du PLUi et version du 05/03/2026 : site du GPU en maintenance (HTTP 503) le 23/12/2026, à 19 h 17, 21 h 30 et 22 h 25. Bloque aussi le modèle cnig_PLUi_2024 du validateur. Le 28/12/2026, l'API du GPU répond de nouveau : 16 documents pour la partition, un seul en production (`1ec64ec9c97708447e9c68179b3ab20a`, déposé le 12/10/2026). Les autres sont marqués supprimés : l'archive du 05/03/2026 n'est peut-être plus servie. Le 28/12/2026, les archives du 05/03/2026 et du 15/09/2026 ont été téléchargées et chargées.

## Prochaine action

- Espace 6, édition en ligne, puis espaces 7 à 11, accueil et analyse multicritère.

## Écarts aux consignes, pour le bilan final

- Au début du projet, `python3 --version` et `python3 -c 1` ont été lancés sur la machine hôte par erreur. Sans effet.
- Le 28/12/2026, `python3 -c 1` a de nouveau été lancé sur l'hôte par erreur, dans un tube. Sans effet.
