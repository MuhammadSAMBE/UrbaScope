# Sources de données

Vérifications faites le 23/12/2026. Les tailles viennent des en-têtes HTTP ou des API de catalogue.
Le statut indique si la source est utilisable dans le projet.
La date de téléchargement réelle de chaque fichier est écrite dans la table `ref.source` au chargement.

« Document public, sans licence indiquée » vaut pour les PDF du serveur `sitdl.lametro.fr` de la Métropole.
Ni le serveur, ni les 63 PDF téléchargés, ni data.gouv.fr n'indiquent de licence (vérifié le 31/12/2026).
Les couches du PLUi publiées par la Métropole sur data.gouv.fr sont sous ODbL. UrbaScope ne les utilise pas.
UrbaScope renvoie à ces PDF par lien et cite la page de chaque extrait recopié.

## Urbanisme

| Source | Producteur | Lien | Licence | Version | Format | Taille | Statut |
|---|---|---|---|---|---|---|---|
| PLUi Grenoble-Alpes Métropole, version du 15/09/2026 | Grenoble-Alpes Métropole, diffusé par l'IGN (GPU) | `https://data.geopf.fr/wfs/ows`, couches `wfs_du:*`, filtre `partition='DU_200040715'` | Licence Ouverte 2.0 | `idurba` 200040715_PLUI_20260915, procédure MC2, publié le 12/10/2026 | WFS 2.0, GeoJSON | 2 808 zones, 10 777 prescriptions surfaciques, 6 370 linéaires, 4 229 ponctuelles, 0 information, 49 communes | Utilisable |
| PLUi, archive ZIP CNIG (versions du 05/03/2026, du 22/07/2026 et du 15/09/2026) | GPU | liste : `https://www.geoportail-urbanisme.gouv.fr/api/document?partition=DU_200040715` ; archive : `https://data.geopf.fr/telechargement/download/pack_plui/PACK_DU_200040715_{id}/{nom}.zip` | Licence Ouverte 2.0 | 16 documents listés le 28/12/2026 ; en production : 200040715_PLUi_20260915 | ZIP CNIG (shapefiles et PDF) | 15,6 Mo par version | Chargé (`gpu_plui_versions`) : versions du 05/03/2026 (document `054a59fddfb4d3fc9068f32717340390`) et du 15/09/2026 (`1ec64ec9c97708447e9c68179b3ab20a`), 48 262 objets |
| Servitudes d'utilité publique, assiettes | Gestionnaires de SUP, diffusé par l'IGN (GPU) | `https://data.geopf.fr/wfs/ows`, couches `wfs_sup:assiette_sup_s`, `_l`, `_p` | Licence Ouverte 2.0 | flux du jour | WFS | 273 assiettes sur les 49 communes : A4, AC1, AC2, AC3, AC4, I4, PM1, PM2, PM3, T1 | Utilisable |
| Servitudes d'utilité publique, générateurs, actes et gestionnaires | Gestionnaires de SUP, diffusé par l'IGN (GPU) | `https://data.geopf.fr/wfs/ows`, couches `wfs_sup:generateur_sup_*`, `servitude`, `servitude_acte_sup`, `acte_sup`, `gestionnaire_sup` ; actes en PDF sous `https://data.geopf.fr/annexes/gpu/documents/` | Licence Ouverte 2.0 | flux du 28/12/2026 | WFS | 3 605 générateurs, 3 300 actes, 9 gestionnaires. Du gestionnaire, seul le nom de l'organisme est gardé | Utilisable |
| PLUi, annexe 1A1, liste récapitulative des SUP | Grenoble-Alpes Métropole | `https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/01_Servitudes_Utilite_publique/1A_Liste_SUP/1A1_Liste_Recap_SUP.pdf` | Document public, sans licence indiquée | mise à jour n°9 du 22/07/2026 | PDF, 60 pages | 2,7 Mo | Utilisable : 28 catégories, références, services, communes citées |
| PLUi, règlement écrit (tomes 1.1, 1.3, 6.1, 6.2) et OAP sectorielles | Grenoble-Alpes Métropole | `https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/3_1_Reglement_ecrit/` et `4_2_OAP_sectorielles/` | Document public, sans licence indiquée | tome 1.1 : modification n°3 du 26/09/2025 ; tome 6.1 : fichier du 12/10/2026 | PDF | 141 Mo | Utilisable : pages des règles du bloc A |
| PLUi, règlements de zone (un PDF par zone, lien `urlfic` du zonage) | Grenoble-Alpes Métropole | `https://sitdl.lametro.fr/urba_posplu/Webcarto/Reglement_zonage/{zone}.pdf` | Document public, sans licence indiquée | fichiers lus le 28/12/2026 (article 1.1 des 48 règlements) et le 29/12/2026 (article 2.1 des 12 règlements AUc, UD3 et UV) | PDF | de 0,19 à 0,73 Mo pour les 14 fichiers relus le 29/12/2026 | Utilisable : règles de l'avis de zone |
| PLUi, archives CNIG des 14 versions déposées depuis 2020 | Grenoble-Alpes Métropole, diffusé par l'IGN (GPU) | liste : `https://www.geoportail-urbanisme.gouv.fr/api/document?partition=DU_200040715` ; archive : `https://www.geoportail-urbanisme.gouv.fr/api/document/{id}/download/DU_200040715.zip` | Licence Ouverte 2.0 | 16 dépôts pour 14 dates, du 28/05/2020 au 15/09/2026 ; listés et téléchargés le 31/12/2026 | ZIP CNIG (shapefiles et PDF) | 178 Mo pour les 14 dépôts retenus, 31 Mo pour les 2 écartés | Chargé (`memoire`) : zonage et prescriptions de chaque version. Pour une date à deux dépôts, le dernier est retenu |
| Tableau des procédures d'évolution du PLUi | Grenoble-Alpes Métropole | `https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/0_Procedure/Tableau_procedures.pdf` | Document public, sans licence indiquée | actualisé au 15/09/2026, lu le 31/12/2026 | PDF | 0,9 Mo | Utilisable : 17 procédures recopiées dans `ref/plui/procedures_plui.csv`, avec leur page |
| Notice explicative du projet de modification n°3 du PLUi, volumes 1, 2, 3.1 et 3.2 | Grenoble-Alpes Métropole | `https://sitdl.lametro.fr/urba_posplu/PLUI_GAM_Projet_Modification3/` | Document public, sans licence indiquée | projet soumis à enquête publique, fichiers du 01/08/2024 ; téléchargés le 31/12/2026 | PDF : 180, 298 et 290 pages pour les volumes 2, 3.1 et 3.2 | 90 Mo | Utilisable : points des 3 communes pilotes recopiés dans `ref/plui/modification3_*.csv`, avec leur page. Le dossier approuvé n'est pas en ligne |
| PLU de Voiron, couche ZONE_URBA des 6 versions déposées | Commune de Voiron, diffusé par l'IGN (GPU) | liste : `https://www.geoportail-urbanisme.gouv.fr/api/document?partition=DU_38563` ; couche lue dans le ZIP distant, sans télécharger l'archive | Licence Ouverte 2.0 | du 25/09/2019 au 01/04/2026 ; lues le 31/12/2026 | GeoPackage extrait | 0,5 Mo par version, au lieu de 340 à 400 Mo par archive | Utilisé pour tester le script QGIS, pas chargé dans la base |
| PLUi, règlements de zone, articles 4.4 (emprise) et 4.6 (hauteur) | Grenoble-Alpes Métropole | `https://sitdl.lametro.fr/urba_posplu/Webcarto/Reglement_zonage/{zone}.pdf` | Document public, sans licence indiquée | modification n°3 du 26/09/2025 (pied de page), lus le 31/12/2026 | PDF | 48 fichiers, 27 Mo | Utilisable : 51 libellés recopiés dans `ref/plui/hauteur_emprise.csv`, avec leur page. Les règlements des versions antérieures ne sont pas en ligne |
| API Carto, module Géoportail de l'urbanisme | IGN | `https://apicarto.ign.fr/api/gpu` | Licence Ouverte 2.0 | appel du 28/12/2026 | API JSON | 15 parcelles | Utilisé pour contrôler la fiche, pas chargé dans la base |
| PLUi, annexes 5A (notice) et 5B (atlas) de la préemption | Grenoble-Alpes Métropole | `https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/05_Preemption/` | Document public, sans licence indiquée | mise à jour n°8 du 5 mars 2026 (atlas : fichier du 04/05/2026) | PDF : notice de 10 pages, atlas de 244 pages d'images à 150 dpi | 1,3 Mo et 88 Mo | Utilisable : 62 lignes de notice, 242 planches, 219 calées |
| Géorisques, API par commune (zonage sismique, radon, PPRN, PPRT, PPRM de la base Gaspar) | Ministère de la Transition écologique, BRGM | `https://georisques.gouv.fr/api/v1/` | Licence Ouverte 2.0 | appel du 28/12/2026 | API JSON | 49 communes, 92 couples PPR-commune | Utilisable. Le service `resultats_rapport_risque` est en maintenance le 28/12/2026 |
| Géorisques, exposition au retrait-gonflement des argiles et secteurs d'information sur les sols | BRGM, Ministère de la Transition écologique | `https://www.georisques.gouv.fr/services`, couches `ms:ALEARG_REALISE`, `ms:SSP_CLASSIF_SIS_GE` | Licence Ouverte 2.0 | flux du 28/12/2026 | WFS 2.0, GeoJSON | 375 zones d'argiles, 34 SIS | Utilisable. Classe d'argile contrôlée contre l'API `/rga` |
| Zonage réglementaire des PPRT de l'Isère | DDT de l'Isère | `https://datacarto.open-datara.fr/wfs`, couche `n_zone_reg_pprt_s_038` | Licence Ouverte 2.0 | flux du 28/12/2026 | WFS 2.0, GeoJSON | 75 zones dans l'emprise | Utilisable |
| Zonage réglementaire des PPRN de l'Isère, WFS | DDT de l'Isère | jeu data.gouv.fr `6863a8933492920481cfefb1`, couche `n_zone_reg_pprn_s_038` | Licence Ouverte 2.0 | mis à jour le 18/03/2026 | WFS | inconnue | Bloqué : le WFS répond « Unauthorized », la couche n'est pas dans le WMS (28/12/2026). Remplacé par l'Atom ci-dessous pour trois plans |
| PPRI Isère amont, zonage réglementaire | DDT de l'Isère | Atom Géo-IDE `fr-120066022-orphan-7a9e9f7f-e4bf-4671-b8c5-c125e5441215`, fiche data.gouv.fr « Modification n°1 du PPRI Isère amont approuvée le 25/02/2026 » | Licence Ouverte 2.0 | zonage approuvé le 30/07/2007 au 1/10 000 et 1/25 000, non modifié par la modification n°1 ; fichier du 06/05/2022 | ZIP, shapefile COVADIS `N_ZONE_REG_PPRN` | 3,4 Mo, 418 zones | Chargé (`pprn`) le 29/12/2026 |
| PPRI Drac aval, zonage réglementaire | DDT de l'Isère | Atom Géo-IDE `fr-120066022-orphan-116c1811-3b73-45ce-a491-b003be3a9664`, fiche data.gouv.fr « Modification n°1 PPRI Drac aval approuvée le 09/01/2026 » | Licence Ouverte 2.0 | zonage approuvé le 17/07/2023 au 1/5 000, non modifié par la modification n°1 ; fichier du 28/07/2023 | ZIP, shapefile COVADIS | 75,9 Mo, 1 914 zones | Chargé (`pprn`) le 29/12/2026 |
| PPRN de Meylan, zonage réglementaire | DDT de l'Isère | Atom Géo-IDE `fr-120066022-orphan-0e213c6f-8b98-47f3-ba35-84494dbc5aae`, fiche data.gouv.fr « PPRN de Meylan approuvé le 16/12/2008 » | Licence Ouverte 2.0 | arrêté n° 2008-11468 du 16/12/2008, plan au 1/5 000 sur fond cadastral ; fichier du 26/10/2020 | ZIP, shapefile COVADIS | 1,3 Mo, 355 zones | Chargé (`pprn`) le 29/12/2026 |
| Règlements et plans PDF des trois PPRN | Préfecture de l'Isère, diffusé par Grenoble-Alpes Métropole | annexes 1D et 1E du PLUi, `https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/01_Servitudes_Utilite_publique/` | Document public, sans licence indiquée | fichiers lus le 29/12/2026 | PDF | 3 règlements et leurs plans de zonage | Utilisés pour le contrôle du zonage et les règles de l'avis |

| Taxe d'aménagement, éléments de taxation votés | DGFiP (application DELTA) | `https://data.economie.gouv.fr/explore/dataset/delta_deliberation_tam_17_01_23/` | Licence Ouverte 2.0 | jeu du 03/03/2026 ; taux 2026 de la Métropole, 2022 du département | API JSON | 5 169 lignes | Utilisable. Pas de ligne 2027 pour la Métropole |
| Valeur forfaitaire et abattement de la taxe d'aménagement | DILA (service-public.gouv.fr) | `https://www.service-public.gouv.fr/particuliers/vosdroits/F23263` | Licence Ouverte 2.0 | vérifiée le 01/01/2026 ; lue le 28/12/2026 | page web | 892 € par m² en 2026 hors Île-de-France | Utilisable. Le texte réglementaire n'a pas été relu sur Légifrance |
| Formalités d'urbanisme d'un projet simple | DILA (service-public.gouv.fr) | `https://www.service-public.gouv.fr/particuliers/vosdroits/` F1986, F20568, F36777, F37932, F3131 | Licence Ouverte 2.0 | vérifiées le 13/02/2026, 07/09/2026, 11/12/2026, 21/07/2026 et 05/12/2025 ; lues le 28/12/2026 | pages web | seuils de surface et cas de déclaration | Utilisable. Les articles cités n'ont pas été relus sur Légifrance (refus 403 le 28/12/2026) |
| Standard CNIG PLU v2024 rev. 2025-06 | CNIG | `https://cnig.gouv.fr/IMG/pdf/252212_standard_cnig_plu_v2024_rev2025-06.pdf` | Licence Ouverte | 24/06/2025, version en vigueur | PDF, 71 pages | 3,1 Mo | Utilisable, cible du contrôle |
| Registres de codes PLU-CC | CNIG | `https://github.com/cnigfr/schema-plan-local-urbanisme/tree/main/standard/registres` | Licence Ouverte | 27/08/2026 et 04/09/2026 (projet v2026-08) | CSV | 40 Ko | Utilisable, comparé au PDF 2025-06 |
| Types énumérés CNIG PLU v2017d | CNIG | dépôt `cnigfr/schema-plan-local-urbanisme`, dossier `versions antérieures/v2017d` | Licence Ouverte | 17/02/2021 | PDF | 259 Ko | Utilisable pour la migration |
| Validateur du GPU | IGN | `https://github.com/IGNF/validator` | CeCILL-B | v4.7.5 du 14/12/2026 | jar Java 21 | 26 Mo | Utilisable. Les modèles `cnig_PLUi_*` sont servis par le site du GPU, en maintenance |

Le CNIG indique les versions acceptées par le GPU : PLU v2022-10 et v2024 rev. 2025-06. Les versions v2013, v2014 et v2017 sont obsolètes.
Un projet de révision v2024 rev. 2026-12 existe (08/12/2026). Il n'est pas publié comme version en vigueur.

## Foncier et droit des sols

| Source | Producteur | Lien | Licence | Version | Format | Taille | Statut |
|---|---|---|---|---|---|---|---|
| Cadastre, parcelles | DGFiP, diffusé par Etalab | `https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/communes/38/<insee>/` | Licence Ouverte 2.0 | millésime 2026-09-01 | GeoJSON gz par commune | 1,6 Mo pour Grenoble | Utilisable |
| DVF géolocalisées | DGFiP, retraité par Etalab | `https://files.data.gouv.fr/geo-dvf/latest/csv/<année>/departements/38.csv.gz` | Licence Ouverte 2.0, avec conditions DVF | mutations du 04/01/2021 au 31/12/2025, mise à jour 16/12/2026 | CSV gz | 1,7 à 2,4 Mo par année ; 108 176 lignes sur les 49 communes | Utilisable, voir conditions |
| Sitadel, autorisations créant des logements | SDES | `https://data.statistiques.developpement-durable.gouv.fr/dido/api/v1/datafiles/8b35affb-55fc-4c1f-915b-7750f974446a/csv` | Licence Ouverte 2.0 | millésime 2026-11 (le 2026-12 sort le 30/12/2026) ; autorisations du 02/01/2013 au 29/10/2026, téléchargées le 23/12/2026 | CSV filtré par l'API DiDo (département 38, 49 communes, colonnes choisies) | 5 286 autorisations | Chargé (`sdes_sitadel`) |
| Sitadel, locaux non résidentiels, aménager, démolir | SDES | même API, fichiers `f8f0700f-806c-40a7-83b1-f21cf507e7c4`, `96883f50-538b-41f9-a059-c6eb97e6a23a`, `1a9a2f0c-56fe-4e69-84a7-fbbda2121f02` | Licence Ouverte 2.0 | millésime 2026-11, téléchargé le 23/12/2026 | CSV filtré | 2 575 locaux, 433 aménager, 540 démolir | Chargé. Ni demandeur, ni SIREN, ni numéro de dossier, ni adresse ne sont demandés à l'API. La note du SDES classe la localisation et le numéro parmi les données indirectement personnelles |
| Consommation d'espaces NAF 2011 à 2025 | Cerema, d'après les fichiers fonciers | `https://www.data.gouv.fr/datasets/consommation-despaces-naturels-agricoles-et-forestiers-du-1er-janvier-2011-au-1er-janvier-2025` | Licence Ouverte 2.0 | 24/07/2026 | CSV (`conso_com.csv`) | 32,6 Mo | Chargé (`cerema_conso`), le 28/12/2026. Surfaces en m² dans le fichier, alors que le dictionnaire annonce des hectares : la part publiée `artcom1125` ne se retrouve qu'avec des m². Un flux négatif de -1 m² (Meylan, 2013) gardé tel quel |

Conditions DVF (article R112 A-3 du livre des procédures fiscales) : aucune réidentification indirecte des personnes, aucune indexation par les moteurs de recherche externes.
UrbaScope n'affiche que des médianes de groupes d'au moins 5 ventes. La démo publique interdit l'indexation (`robots.txt` et balise `noindex`).

## Référentiels

| Source | Producteur | Lien | Licence | Version | Format | Taille | Statut |
|---|---|---|---|---|---|---|---|
| BD TOPO, bâtiments | IGN | `https://data.geopf.fr/wfs/ows`, couche `BDTOPO_V3:batiment` | Licence Ouverte 2.0 | flux du 23/12/2026 | WFS | 132 903 bâtiments dans les 49 communes, 58 Mo en base | Chargé (`ign_bdtopo_batiment`) |
| BD TOPO, emprises à exclure du potentiel | IGN | même flux, couches `zone_d_activite_ou_d_interet`, `equipement_de_transport` (parkings), `terrain_de_sport`, `cimetiere` | Licence Ouverte 2.0 | flux du 23/12/2026 | WFS | 4 373 emprises | Chargé (`ign_bdtopo_emprises`) |
| ADMIN EXPRESS COG, communes | IGN | `https://data.geopf.fr/wfs/ows`, couche `ADMINEXPRESS-COG.LATEST:commune` | Licence Ouverte 2.0 | dernière édition | WFS | 49 objets | Utilisable |
| RGE ALTI | IGN | `https://data.geopf.fr/wms-r/wms`, couche `ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES`, format `image/x-bil;bits=32` | Licence Ouverte 2.0 | flux du 23/12/2026 | WMS raster 32 bits, demandé à 5 m | 4 tuiles, 130 Mo bruts ; MNT final 88 Mo en GeoTIFF compressé, hors Git | Chargé (`ign_rgealti`) |
| Base Adresse Nationale, géocodage | IGN et ANCT | `https://data.geopf.fr/geocodage/search` (index `address` et `parcel`) | Licence Ouverte 2.0 | service public | API JSON | sans objet | Utilisable, testé sur « 1 place de Verdun Grenoble » et une référence cadastrale |

## Observatoire

| Source | Producteur | Lien | Licence | Version | Format | Taille | Statut |
|---|---|---|---|---|---|---|---|
| Recensement : logement, population, ménages | INSEE | API Melodi `https://api.insee.fr/melodi/` (jeux `DS_RP_LOGEMENT_COMP`, `DS_POPULATIONS_HISTORIQUES`, `DS_RP_FAMILLE_COMP`) | Licence Ouverte 2.0 | mises à jour 2026 | API JSON et CSV, sans clé | quelques Mo | Utilisable |
| Série historique du recensement | INSEE | API Melodi `https://api.insee.fr/melodi/data/DS_RP_SERIE_HISTORIQUE`, une requête par commune | Licence Ouverte 2.0 | recensements 1968 à 2023 | API JSON | 2 205 valeurs pour 49 communes | Chargé (`insee_rp_serie`) le 28/12/2026 : population, logements, résidences principales et secondaires, vacants |
| Base permanente des équipements, dénombrement | INSEE | `https://api.insee.fr/melodi/file/DS_BPE/DS_BPE_2025_CSV_FR` | Licence Ouverte 2.0 | BPE 2025, 17/11/2026 | CSV | à mesurer | Utilisable |
| BPE géolocalisée, région 84 | INSEE | `donnees-2025-reg84.parquet` sur data.gouv.fr | Licence Ouverte 2.0 | 18/08/2026 | Parquet | 1,97 Go | Lecture partielle par requêtes HTTP (DuckDB), pas de téléchargement complet |
| LOVAC, logements vacants du parc privé | Ministère de la Transition écologique | `https://www.data.gouv.fr/datasets/logements-vacants-du-parc-prive-par-commune-departement-region-france-de-2020-a-2026` | Licence Ouverte 2.0 | 2020 à 2026, publié 25/06/2026 | CSV | 7,6 Mo | Utilisable, secret statistique appliqué par le producteur |
| RPLS, logement social | SDES | `https://www.data.gouv.fr/datasets/donnees-detaillees-au-logement-du-repertoire-des-logements-locatifs-des-bailleurs-sociaux-rpls` | Licence Ouverte | 20/01/2026 | CSV | à mesurer | Utilisable, agrégé à la commune |
| Géorisques, API GASPAR | BRGM et DGPR | `https://georisques.gouv.fr/api/v1/` (`gaspar/risques`, `gaspar/azi`, `mvt`) | Licence Ouverte 2.0 | service public | API JSON | sans objet | Utilisable |
| Géorisques, WFS risques | BRGM | `https://mapsref.brgm.fr/wxs/georisques/risques` (EAIP, périmètres PPRN, aléa retrait-gonflement, cavités, mouvements) | Licence Ouverte 2.0 | service public | WFS | à mesurer | Utilisable |
| Enveloppe des PPRN | DDT de l'Isère | servitude PM1 du GPU (`130010960_SUP_38_PM1`) | Licence Ouverte 2.0 | flux du jour | WFS | 13 assiettes autour de Grenoble | Utilisable. Ne dit pas si l'on peut construire |
| Espaces protégés, ZNIEFF, Natura 2000 | PatriNat (OFB, MNHN) | `https://data.geopf.fr/wfs/ows`, couches `patrinat_znieff1`, `patrinat_znieff2`, `patrinat_sic`, `patrinat_zps`, `patrinat_apb`, `patrinat_rnn`, `patrinat_rnr` | Licence Ouverte 2.0 | flux du jour | WFS | à mesurer | Utilisable |
| Trame verte et bleue du SRADDET | Région Auvergne-Rhône-Alpes, diffusé par le CRAIG | jeux « Trame verte et bleue - SRADDET Auvergne-Rhône-Alpes » sur data.gouv.fr | Licence Ouverte 2.0 | 19/06/2026 | à lire | à mesurer | Utilisable |
| Zones climatiques locales (LCZ) | Cerema | `lcz-spot-2022-grenoble.zip` sur data.gouv.fr | Licence Ouverte 2.0 | images 2022, version du 10/12/2024 | ZIP vecteur | 136 Mo | Utilisable pour la chaleur, à la place d'un calcul Landsat |
| GTFS réseau TAG | SMMAG | `https://transport.data.gouv.fr/datasets/horaires-theoriques-du-reseau-tag` | ODbL | mise à jour 18/12/2026 | GTFS | à mesurer | Utilisable, attribution et partage à l'identique de la base |
| OpenStreetMap, réseau piéton et cyclable | contributeurs OSM | API Overpass, ou extrait Geofabrik `rhone-alpes-latest.osm.pbf` | ODbL | 23/12/2026 | JSON ou PBF | extrait régional 536 Mo | Utilisable par Overpass sur l'emprise de la métropole |

## Textes juridiques cités

| Texte | Objet | Référence |
|---|---|---|
| Loi n° 2021-1104 du 22 août 2021 (Climat et résilience), articles 191 et 194 | Objectif ZAN en 2050, réduction de moitié de la consommation 2021 à 2031 par rapport à 2011 à 2021 | Légifrance JORFTEXT000043956924 |
| Loi n° 2023-630 du 20 juillet 2023 | Mise en œuvre du ZAN, garantie communale d'un hectare | Légifrance JORFTEXT000047866733, JO du 21/07/2023 |
| Proposition de loi TRACE | Assouplissement de la trajectoire | Adoptée au Sénat le 18/03/2025, non promulguée au 23/12/2026 d'après la presse spécialisée. Non appliquée |
| Code du patrimoine, articles L.621-30 et L.621-32 | Abords des monuments historiques. Pas d'AC1 dans le périmètre d'un SPR | Cités par l'annexe 1A1 du PLUi, page 9 du PDF. Non relus sur Légifrance |
| Code de l'environnement, articles L.341-1 à L.341-15-1 | Sites classés et inscrits (AC2) | Cités par l'annexe 1A1, page 14. Effet tiré du tome 1.3 du règlement, page 45 du PDF |

Légifrance bloque les requêtes automatiques. Les identifiants ci-dessus sont à confirmer à la main.
Le 28/12/2026, Légifrance, le CNIG et geoinformations ont aussi refusé la lecture automatique (HTTP 403).
Les références des servitudes sont donc reprises de l'annexe 1A1, sans être relues sur Légifrance.

## Références de méthode

| Document | Producteur | Lien | Usage |
|---|---|---|---|
| Journées nationales des données foncières 2025, retour du parcours 1 | Cerema | `https://datafoncier.cerema.fr/sites/datafoncier/files/inline-files/JNDF%202025_Retour_parcours1.pdf` | Seuil de 400 m² : 65 % des logements des tissus denses analysés sont sur une parcelle de moins de 400 m² |
| Fiche technique Gisements fonciers, UrbanSIMUL | Cerema | `https://urbansimul.cerema.fr/sites/urbansimul/files/fichiers/2024/07/Fiche%20technique%20-%20Gisements_Fonciers_US_web_v2024-1.pdf` | Étapes du repérage : zones ouvertes, retrait du bâti et des parties inconstructibles, des terrains non mobilisables, des portions trop pentues |
| Registre national d'immatriculation des copropriétés (RNIC) | Anah | `https://www.data.gouv.fr/datasets/registre-national-dimmatriculation-des-coproprietes` | Non utilisé. CSV de 432 Mo ; d'après le Cerema, la référence cadastrale n'est renseignée que pour 65 % des copropriétés |

Les seuils de 5 % de bâti, 20 % de pente et 10 m de largeur ne viennent d'aucune source : ce sont des hypothèses UrbaScope, réglables dans l'interface.

## Données absentes et adaptations

| Besoin | Constat | Adaptation |
|---|---|---|
| Archive ZIP du PLUi et version du 05/03/2026 | Site du GPU en maintenance | Chargement par WFS. Contrôle de l'archive et de `lib_idzone` dans l'archive reporté |
| Informations (`info_surf`, `info_lin`, `info_pct`) | 0 objet dans le flux pour ce PLUi | Couches prévues, vides. Signalé dans l'interface |
| Chaleur | Pas de mesure locale ouverte trouvée | LCZ du Cerema, avec la méthode et ses limites |
| Zonage réglementaire PPR | WFS de la DDT refusé ; pas de flux national pour l'Isère | Atom de la DDT pour les trois PPRN de Grenoble et Meylan ; ailleurs, servitude PM1 du GPU |
| Dossiers d'instruction | Données personnelles, non ouvertes | Dossiers fictifs générés, marqués comme tels |
| Localisation Sitadel | Référence cadastrale du dépôt, souvent disparue après division | Logements : 52,7 % à la parcelle, 42,1 % à la section, 5,2 % à la commune. Carte en carreaux de 200 m |
| Unités foncières | Les fichiers fonciers du Cerema les donnent, mais ne sont ouverts qu'aux ayants droit | Potentiel calculé par parcelle cadastrale, limite affichée |
| Espaces communs des copropriétés | RNIC incomplet sur la référence cadastrale | Exclusion des parcelles trouées ; les autres restent « à vérifier » |

## Textes de loi de l'espace 5

Vérifiés le 28/12/2026 sur les pages suivantes. Le texte de Légifrance n'a pas été lu directement.

| Texte | Page lue | Ce qui en est repris |
|---|---|---|
| Loi n° 2021-1104 du 22 août 2021, articles 191 et 194 | `https://www.anil.org/aj-loi-artificialisation-sols-zan/` (à jour au 11/06/2024) | ZAN en 2050 ; réduction de moitié sur 2021-2031 par rapport à 2011-2021 ; définition de la consommation ; déclinaison SRADDET, SCoT, PLUi |
| Loi n° 2023-630 du 20 juillet 2023 | même page | Surface minimale d'un hectare sur 2021-2031 pour une commune couverte par un PLU. Numéro d'article non lu |
| Loi n° 2026-403 du 26 mai 2026, décision n° 2026-903 DC du 21 mai 2026 | `https://www.reglementation-environnement.com/loi-trace-zan-mai-2026-decrets-application-collectivites/` (mise à jour du 19/10/2026) | Dispositions ZAN censurées ; cadre de 2021 et 2023 seul applicable |
| Proposition de loi TRACE | `https://www.senat.fr/questions/base/2026/qSEQ26060949G.html` (question et réponse du 24/06/2026) | Adoptée par le Sénat, non inscrite à l'Assemblée nationale |
