# UrbaScope

Que peut-on faire sur une parcelle, qu'est-ce qui l'empêche, qu'est-ce qui a changé ?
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

1. Pour un projet simple (maison, extension, division, démolition, clôture), quel avis donnent les données publiées ?
2. Quelles règles décident, et lesquelles restent à vérifier ?
3. Qu'est-ce qui a changé entre le PLUi du 05/03/2026 et celui du 15/09/2026 ?
4. Le PLUi publié respecte-t-il le standard CNIG ?
5. Quels prix fonciers, quelles autorisations et quelle consommation d'espaces par commune ?

## Données

| Donnée | Source et date | Licence | Limite |
|---|---|---|---|
| PLUi : zones, prescriptions | Géoportail de l'urbanisme (GPU), version du 15/09/2026 | Licence Ouverte 2.0 | flux sans objet d'information |
| Règlement du PLUi | Métropole, règlements de zone et tomes 1.1, 1.3, 6.1 | Licence Ouverte 2.0 | lu pour les articles 1.1 et 2.1 |
| Versions du PLUi | archives CNIG du GPU, 05/03/2026 et 15/09/2026 | Licence Ouverte 2.0 | deux versions comparées |
| Servitudes | GPU, flux du 28/12/2026 ; annexe 1A1 du PLUi | Licence Ouverte 2.0 | catégories sans périmètre publié |
| Préemption | annexes 5A et 5B du PLUi, mise à jour du 05/03/2026 | Licence Ouverte 2.0 | atlas en images, 219 planches calées sur 242 |
| Risques | Géorisques et DDT de l'Isère, 28 et 29/12/2026 | Licence Ouverte 2.0 | zonage des PPRN croisé à Grenoble et Meylan seulement |
| Cadastre | Etalab | Licence Ouverte 2.0 | parcelle, pas unité foncière |
| Taxe d'aménagement | DGFiP, jeu du 03/03/2026 | Licence Ouverte 2.0 | pas de taux 2027 |
| Autorisations | Sitadel (SDES), millésime 2026-11 | Licence Ouverte 2.0 | ni refus, ni dossiers en cours |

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

Détail des seuils : [docs/methodes.md](docs/methodes.md). Une parcelle de la question à la réponse : [docs/etude_de_cas.md](docs/etude_de_cas.md).

## Outils

| Outil | Rôle |
|---|---|
| PostgreSQL 17, PostGIS 3.5 | stockage, croisements, contrôle CNIG en SQL |
| Python 3.14, GDAL 3.13, dans Docker | téléchargement, chargement, lecture des PDF |
| FastAPI | API en lecture seule sur le schéma `diffusion` |
| Martin, PMTiles | tuiles vectorielles, en local et dans la démo |
| React, MapLibre GL | interface cartographique |
| jsPDF | export PDF de la fiche |
| pytest, Vitest, Playwright | tests des données, de l'avis et des parcours |
| GitHub Actions, GitHub Pages | intégration continue, démo statique |

## Résultats

Chiffres recalculés depuis la base le 29/12/2026.

| Chiffre | Lecture |
|---|---|
| 163 857 parcelles dans 49 communes | la fiche couvre tout le territoire |
| 24 184 objets du PLUi : 2 808 zones et 21 376 prescriptions | règles croisées avec chaque parcelle |
| 23 625 fiches pilotes, projet de maison : 634 favorables, 13 819 sous conditions, 3 533 à vérifier, 5 639 défavorables | avant le croisement du zonage des PPRN, 16 740 avis restaient « à vérifier » ; 2 074 des restants sont des parcelles en limite de zone |
| 130 parcelles à règle changée, dans 30 communes | entre mars et septembre 2026 ; 126 sur au moins 5 % de leur surface |
| 8 144 parcelles touchées par une correction d'écriture ou un lien seulement | la fiche les sépare des vrais changements |
| 27 915 anomalies CNIG, dont 26 992 sur 3 règles systématiques | le reste se lit règle par règle sur la carte |
| 33 964 ventes DVF retenues sur 47 440 | prix médians diffusés par groupe d'au moins 5 ventes |

<p>
<img src="docs/captures/fiche_contrainte_ordinateur.png" alt="Fiche d'une parcelle très contrainte, sur ordinateur" width="64%">
<img src="docs/captures/fiche_modifiee_telephone.png" alt="Fiche d'une parcelle modifiée, sur téléphone" width="30%">
</p>

## Vérification, limites, suite prévue

- Vérification : 15 parcelles comparées à l'API Carto GPU de l'IGN, sans écart sur les zones, les prescriptions
  et les servitudes. Les trois parcelles d'exemple ont été relues à la main dans les règlements.
- Tests : pytest, tests SQL, Vitest et Playwright en local. L'intégration continue lance le contrôle d'écriture,
  pytest sans base, les types, Vitest et la construction de la démo.
- Limites : zonage des PPRN croisé à Grenoble et Meylan seulement. Ailleurs dans une enveloppe PM1, et en limite de zone, l'avis reste « à vérifier ».
  Articles du code de l'urbanisme cités par service-public.gouv.fr, non relus sur Légifrance.
  Hauteurs maximales du plan affichées, sans comparaison au projet. Emprise au sol du règlement non lue.
- Démo : toutes les parcelles de Grenoble, Meylan et Vaulnaveys-le-Haut, et les parcelles à règle changée.
- Suite prévue : édition en ligne avec rôles, habitat et population, risques, mobilité, ville en 3D,
  catalogue open data, analyse multicritère.

## Installation

Il faut Docker et Node 22. Python ne tourne que dans les conteneurs.

```sh
cp .env.example .env      # puis changer les mots de passe
make construire           # images de la base et des scripts
make demarrer             # base (port 55432), API (8710), tuiles (8711)
make charger              # téléchargement et chargement, environ 0,6 Go de données brutes
make controler            # contrôle CNIG
make tests                # pytest, tests SQL, Vitest
make web                  # interface sur http://localhost:5180
make demo                 # démo statique dans web/dist
```

Modèle : [docs/modele.md](docs/modele.md). Dictionnaire : [docs/dictionnaire.md](docs/dictionnaire.md).
Décisions techniques : [docs/decisions/](docs/decisions/). Code sous licence MIT, données sous la licence de leur producteur.
