# UrbaScope

Comment les règles du PLUi ont-elles changé depuis 2020, et où ? Que peut-on faire sur une parcelle, et qu'est-ce qui l'empêche ?
UrbaScope répond pour les 49 communes de Grenoble-Alpes Métropole, avec des logiciels libres et des données ouvertes.

Démo : https://muhammadsambe.github.io/UrbaScope/

Document d'information sans valeur juridique. Seul le document approuvé par la collectivité fait foi.

![Accueil](docs/captures/accueil_ordinateur.png)

## Contexte

- Territoire : Grenoble-Alpes Métropole, 49 communes, un PLUi approuvé le 20/12/2019 et modifié depuis.
- Problème : la règle d'une parcelle est dispersée entre le zonage, les prescriptions, les servitudes,
  la préemption et les risques. Chaque pièce a son format et sa date.
- Utilisateurs : instructeur du droit des sols, chargé d'études en planification, porteur de projet.
- Cadre : PLUi et son règlement, servitudes d'utilité publique (SUP), droit de préemption urbain (DPU),
  standard CNIG PLU v2024 rev. 2025-06.

## Questions traitées

1. Entre deux des 14 versions du PLUi déposées depuis 2020, quelles zones ont changé, de quelle nature, et où ?
   Ce que la notice de la modification n°3 annonçait se retrouve-t-il ? Qu'a-t-on autorisé et vendu ensuite ?
2. Pour un projet simple (maison, extension, division, démolition, clôture), quel avis donnent les données publiées ?
3. Quelles règles décident, et lesquelles restent à vérifier ?
4. Qu'est-ce qui a changé entre le PLUi du 05/03/2026 et celui du 15/09/2026 ?
5. Le PLUi publié, et chacune de ses 14 versions, respecte-t-il le standard CNIG ?
6. Quels prix fonciers, quelles autorisations et quelle consommation d'espaces par commune ?

## Données

| Donnée | Source et date | Licence | Limite |
|---|---|---|---|
| PLUi : zones, prescriptions | Géoportail de l'urbanisme (GPU), version du 15/09/2026 | Licence Ouverte 2.0 | flux sans objet d'information |
| Règlement du PLUi | Métropole, règlements de zone et tomes 1.1, 1.3, 6.1 | sans licence indiquée | lu pour les articles 1.1 et 2.1 |
| Versions du PLUi | archives CNIG du GPU, 14 versions du 28/05/2020 au 15/09/2026 | Licence Ouverte 2.0 | zonage comparé ; prescriptions chargées, pas encore comparées |
| Procédures, hauteur et emprise | tableau des procédures de la Métropole ; règlement par zone, articles 4.4 et 4.6 | sans licence indiquée | seul le règlement en vigueur est en ligne |
| Notice de la modification n°3 | projet soumis à enquête publique, fichiers du 01/08/2024 | sans licence indiquée | relue pour 3 communes pilotes ; le dossier approuvé n'est pas en ligne |
| Servitudes | GPU, flux du 28/12/2026 ; annexe 1A1 du PLUi | Licence Ouverte 2.0 (GPU) ; annexe 1A1 sans licence indiquée | catégories sans périmètre publié |
| Préemption | annexes 5A et 5B du PLUi, mise à jour du 05/03/2026 | sans licence indiquée | atlas en images, 219 planches calées sur 242 |
| Risques | Géorisques et DDT de l'Isère, 28 et 29/12/2026 | Licence Ouverte 2.0 | zonage des PPRN croisé à Grenoble et Meylan seulement |
| Cadastre | Etalab | Licence Ouverte 2.0 | parcelle, pas unité foncière |
| Taxe d'aménagement | DGFiP, jeu du 03/03/2026 | Licence Ouverte 2.0 | pas de taux 2027 |
| Autorisations | Sitadel (SDES), millésime 2026-11 | Licence Ouverte 2.0 | ni refus, ni dossiers en cours |
| Ventes | DVF (DGFiP, Etalab), du 01/01/2021 au 31/12/2025 | Licence Ouverte 2.0, conditions d'usage DVF | prix diffusés par groupe d'au moins 5 ventes |

Liste complète, liens et tailles : [docs/sources.md](docs/sources.md).
Les dossiers d'instruction de l'espace 4 sont fictifs, et l'interface le signale.

## Méthodologie

```mermaid
flowchart LR
    A[Téléchargement<br>WFS, API, PDF] --> B[Chargement<br>PostGIS, EPSG:2154]
    B --> C[Croisements<br>parcelle et couches]
    B --> G[Contrôle CNIG]
    C --> D[Vues diffusion<br>rôle en lecture]
    D --> E[API et tuiles]
    E --> F[Avis calculé<br>dans l'interface]
```

- Croisement : part de la parcelle couverte par chaque zone, prescription et servitude. Contacts sous 1 m² ignorés.
- Seuil de 5 % : une règle sous 5 % de la parcelle ne décide pas seule de l'avis.
  Sous ce seuil, la bande de zone a une largeur médiane de 0,11 m : c'est un écart de calage avec le cadastre.
- Règles générales : l'OAP paysage (18-05) et le stationnement (44-00) couvrent 100 % des parcelles.
  Elles ne distinguent pas une parcelle et n'abaissent pas l'avis.
- Changements : un objet retracé à l'identique diffère de 0,01 m² au plus. Le seuil de 1 m² ne garde que les vrais changements.
- Préemption : planches de l'atlas calées sur le cadastre, écart médian de 0,50 m. Au-delà de 2,5 m : « non ».
- PPRN de Grenoble et Meylan : zonage de la DDT contrôlé contre les plans PDF, de 94,5 % à 99,8 % d'accord.
  Une limite à moins d'un demi-millimètre du plan (2,5 à 12,5 m) laisse l'avis « à vérifier ».
- Avis : la raison la plus grave l'emporte. Tout doute donne « à vérifier ».
- Mémoire du PLUi : une zone change si son libellé change. Les morceaux de 50 m² ou moins et les bandes de moins de 2 m sont écartés.
  Chaque changement est classé par la hauteur et l'emprise du règlement, avec la page citée.
- Annoncé et constaté : chaque couple de zones annoncé par la notice est cherché parmi les zones changées de la même commune.
  Un écart est relu à la main et reste « à expliquer ».
- Et après : autorisations et ventes des parcelles changées et de leurs voisines inchangées, sur des fenêtres égales.
  Ce sont des effectifs, sans lien de cause.
- Contrôle des 14 versions : seules les règles valables pour les standards v2017d et v2024 sont gardées.

Détail des seuils : [docs/methodes.md](docs/methodes.md). Une parcelle de la question à la réponse : [docs/etude_de_cas.md](docs/etude_de_cas.md).

## Outils

| Outil | Rôle |
|---|---|
| PostgreSQL 17, PostGIS 3.5 | stockage, croisements, contrôle CNIG en SQL |
| Python 3.14, GDAL 3.13, dans Docker | téléchargement, chargement, lecture des PDF |
| QGIS 3.40, dans Docker sans écran | projet relié à PostGIS, mise en page, script de comparaison de deux PLU |
| FastAPI | API en lecture seule sur le schéma `diffusion` |
| Martin, PMTiles | tuiles vectorielles, en local et dans la démo |
| React, MapLibre GL | interface cartographique |
| jsPDF | export PDF de la fiche |
| pytest, Vitest, Playwright | tests des données, de l'avis et des parcours |
| GitHub Actions, GitHub Pages | intégration continue, démo statique |

## Résultats

Chiffres recalculés depuis la base le 29/12/2026, et le 31/12/2026 pour la mémoire du PLUi.

| Chiffre | Lecture |
|---|---|
| 835 ha de zonage changé entre le 28/05/2020 et le 15/09/2026, dans 38 communes | 8 552 parcelles touchées à plus de 5 % ; 553 ha en baisse de constructibilité, 112 ha en hausse, 43 ha passés en zone A ou N |
| 16 dépôts pour 14 dates | le dernier dépôt est retenu ; au 07/11/2025, le dépôt écarté porte déjà le zonage du 05/03/2026 |
| 163 857 parcelles dans 49 communes | la fiche couvre tout le territoire |
| 24 184 objets du PLUi : 2 808 zones et 21 376 prescriptions | règles croisées avec chaque parcelle |
| 23 625 fiches pilotes, projet de maison : 634 favorables, 13 819 sous conditions, 3 533 à vérifier, 5 639 défavorables | avant le croisement du zonage des PPRN, 16 740 avis restaient « à vérifier » ; 2 074 des restants sont des parcelles en limite de zone |
| 130 parcelles à règle changée, dans 30 communes | entre mars et septembre 2026 ; 126 sur au moins 5 % de leur surface |
| 8 144 parcelles touchées par une correction d'écriture ou un lien seulement | la fiche les sépare des vrais changements |
| 27 915 anomalies CNIG, dont 26 992 sur 3 règles systématiques | le reste se lit règle par règle sur la carte |
| 33 964 ventes DVF retenues sur 47 440 | prix médians diffusés par groupe d'au moins 5 ventes |
| Modification n°3, 3 communes pilotes : 14 couples de zones annoncés et retrouvés, 0 non retrouvé, 2 constatés et non annoncés | les 12 parcelles citées par la notice sont touchées ; les 2 écarts, à Meylan, sont à expliquer |
| Contrôle des 14 versions : 0 anomalie en 2020, 2 844 en janvier 2025, 45 en septembre 2026 | le pic de 2025 vient d'une seule cause : DATAPPRO porte la date de la modification n°2 |
| Modification n°1, constructibilité en baisse : 13 autorisations avant et 18 après sur 2 757 parcelles changées | 88 puis 63 sur 11 223 voisines ; effectifs trop faibles pour conclure |

![Mémoire du PLUi, du 22/04/2022 au 16/12/2022](docs/captures/memoire_ordinateur.png)

<p>
<img src="docs/captures/fiche_contrainte_ordinateur.png" alt="Fiche d'une parcelle très contrainte, sur ordinateur" width="64%">
<img src="docs/captures/fiche_modifiee_telephone.png" alt="Fiche d'une parcelle modifiée, sur téléphone" width="30%">
</p>

## Projet QGIS

`qgis/urbascope.qgz` lit la base PostGIS par le service PostgreSQL « urbascope ». Le projet ne contient aucun mot de passe.
Il montre les zones changées du 28/05/2020 au 15/09/2026, colorées par nature, avec leurs étiquettes et une mise en page A4.

![Mise en page QGIS des zones changées](docs/captures/qgis_mise_en_page.png)

Ouvrir le projet sur le poste :

1. Copier `qgis/pg_service.conf.example` dans `~/.pg_service.conf`, puis ajouter `password=` avec le mot de passe de `urba_lecteur`.
2. Démarrer la base (`make demarrer`), puis ouvrir `qgis/urbascope.qgz` dans QGIS 3.40 ou plus.

Comparer deux versions d'un PLU au format CNIG :

1. Dans la boîte à outils de traitements, bouton Python, « Ajouter un script à la boîte à outils », choisir `qgis/comparer_versions_plu.py`.
2. Lancer « Comparer deux versions d'un PLU au format CNIG » (groupe UrbaScope).
   Entrées : les deux couches ZONE_URBA, le champ du libellé, 50 m² et 2 m par défaut.
3. Sorties : une couche des morceaux changés et un CSV par couple de libellés.

Sans QGIS sur le poste : `make qgis` refait le projet et sa mise en page dans le conteneur. `make qgis-exemple` lit les zonages de Voiron,
`make tests-qgis` compare le résultat au calcul SQL sur la Métropole et à deux passages de Voiron.

## Vérification, limites, suite prévue

- Vérification : 15 parcelles comparées à l'API Carto GPU de l'IGN, sans écart sur les zones, les prescriptions
  et les servitudes. Les trois parcelles d'exemple ont été relues à la main dans les règlements.
- Tests : pytest, tests SQL, Vitest et Playwright en local. L'intégration continue lance le contrôle d'écriture,
  pytest sans base, les types, Vitest et la construction de la démo.
- Limites : zonage des PPRN croisé à Grenoble et Meylan seulement. Ailleurs dans une enveloppe PM1, et en limite de zone, l'avis reste « à vérifier ».
  Articles du code de l'urbanisme cités par service-public.gouv.fr, non relus sur Légifrance.
  Hauteurs maximales du plan affichées, sans comparaison au projet. Emprise au sol lue pour la mémoire du PLUi, pas encore pour l'avis de la fiche.
  Mémoire : les parcelles touchées dépassent les minimums attendus de 1 % à 8 %, écart expliqué en partie ([docs/methodes.md](docs/methodes.md)).
- Démo : toutes les parcelles de Grenoble, Meylan et Vaulnaveys-le-Haut, et les parcelles à règle changée.
- Mémoire : annoncé et constaté sur 3 communes pilotes seulement, et sur la notice du projet, pas du dossier approuvé.
  Les prescriptions des 14 versions sont contrôlées, pas encore comparées.
- Suite prévue : édition en ligne avec rôles, habitat et population, risques, mobilité, ville en 3D,
  catalogue open data, analyse multicritère.

## Installation

Il faut Docker et Node 22. Python ne tourne que dans les conteneurs.

```sh
cp .env.example .env      # puis changer les mots de passe
make construire           # images de la base et des scripts
make demarrer             # base (port 55432), API (8710), tuiles (8711)
make charger              # téléchargement et chargement, environ 0,8 Go de données brutes, dont 0,24 Go pour les versions du PLUi
make controler            # contrôle CNIG
make tests                # pytest, tests SQL, Vitest
make web                  # interface sur http://localhost:5180
make demo                 # démo statique dans web/dist
make qgis                 # projet QGIS et mise en page, image de 2,1 Go
```

Modèle : [docs/modele.md](docs/modele.md). Dictionnaire : [docs/dictionnaire.md](docs/dictionnaire.md).
Décisions techniques : [docs/decisions/](docs/decisions/). Code sous licence MIT, données sous la licence de leur producteur.
