# Méthodes, seuils et limites

Chaque calcul est fait en Lambert 93 (EPSG:2154). Les surfaces sont donc en mètres carrés réels.

## Mémoire du PLUi

### Versions retenues

Le Géoportail de l'urbanisme liste 16 dépôts du PLUi pour 14 dates, du 28/05/2020 au 15/09/2026.
Pour une date à deux dépôts, UrbaScope garde le dernier déposé. La règle est affichée dans l'espace.

- Le 22/07/2026, les deux dépôts sont identiques, fichier par fichier.
- Le 07/11/2025, le dépôt retenu (16/12/2025) porte le zonage du 26/09/2025.
  Le dépôt écarté (15/12/2025) porte déjà le zonage du 05/03/2026.
  Les changements de la modification n°4 à Sassenage (25,8 ha) apparaissent donc au dépôt du 05/03/2026.
- L'archive du 10/03/2023 contient des fichiers nommés 20221216. La date retenue est celle du nom du document.
- La mise à jour n°2 (01/03/2021) et la modification n°2 (05/07/2024) n'ont pas de dépôt propre.
  Elles sont rattachées au dépôt suivant, et l'espace le dit.
- Les versions de 2020, 2021 et avril 2022 n'ont que les zones et les prescriptions, sans pièces écrites.

### Zone changée

Deux versions sont comparées zone à zone, en Lambert 93.

1. Une zone de même libellé et de même géométrie dans les deux versions est écartée.
2. Les zones restantes sont croisées. Seuls les morceaux dont le libellé diffère sont gardés.
3. Un morceau de 50 m² ou moins est écarté. Une bande de moins de 2 m de large aussi (tampon de 1 m vers l'intérieur vide).
   Ces morceaux viennent du retracé des limites, pas d'un choix de zonage.
4. Un morceau est rangé dans la commune de son point intérieur.

Un zonage identique donne « zonage inchangé ». Cela ne veut pas dire que rien n'a changé :
le règlement écrit, les prescriptions ou les annexes ont pu évoluer.

### Nature du changement

Les règles sont appliquées dans cet ordre. La première qui s'applique donne la classe.

| Classe | Condition |
|---|---|
| Passage en zone agricole ou naturelle | type après A ou N, type avant ni A ni N |
| Ouverture à l'urbanisation | type avant A, N ou AUs ; type après U ou AUc |
| Constructibilité en hausse ou en baisse | hauteur et emprise varient dans le même sens, ou l'une varie et l'autre est égale |
| Nouveau secteur | libellé d'arrivée absent de la version de départ, avec une valeur manquante ou des valeurs égales |
| Simple changement de nom | libellé d'arrivée déjà présent, hauteur et emprise égales |
| Non classé | libellé déjà présent et une valeur manquante, ou hauteur et emprise en sens contraire |

La hauteur (article 4.6) et l'emprise au sol (article 4.4) viennent du règlement écrit par zone.
Chaque valeur est recopiée avec sa page dans `ref/plui/hauteur_emprise.csv`.
Un libellé absent du fichier prend la règle de son plus long préfixe : UD3d suit UD3 s'il n'a pas de ligne propre.
« Non réglementée » compte comme la valeur la plus haute.
Une hauteur fixée seulement par un plan graphique est « non lisible » : UCRU1, UCRU6, UCRU11, UCRU12, UCRU12ô.

Seul le règlement en vigueur est en ligne (modification n°3 du 26/09/2025).
Une zone a pu avoir d'autres valeurs avant. La classe compare donc deux libellés, pas deux versions du règlement.

### Parcelles touchées

Une parcelle est touchée si plus de 5 % de sa surface est dans un morceau changé.
Le cadastre est celui d'Etalab, millésime « latest » (mises à jour jusqu'au 04/09/2026).
L'histoire d'une parcelle garde les versions où sa zone couvre au moins 0,5 % de sa surface.

### Ordres de grandeur

Calcul sur les 49 communes, comparé aux ordres de grandeur de la demande.

| Passage | Surface calculée | Surface attendue | Parcelles, 49 communes | Minimum attendu, 46 communes |
|---|---:|---:|---:|---:|
| 22/04/2022 au 16/12/2022 | 274,8 ha | 275 ha | 3 103 | 2 999 |
| 08/03/2024 au 15/01/2025 | 281,9 ha | 282 ha | 3 580 | 3 321 |
| 11/07/2025 au 26/09/2025 | 246,5 ha | 247 ha | 1 767 | 1 736 |
| 07/11/2025 au 05/03/2026 | 25,8 ha | 26 ha | 95 | 94 |
| 28/05/2020 au 15/09/2026 | 835,4 ha | 835 ha | 8 552 | 8 157 |

Les surfaces sont retrouvées. Les parcelles dépassent toujours le minimum, de 1 % à 8 %.
Cet écart n'est expliqué qu'en partie.

- Retirer 3 communes ne l'explique pas : le passage de 2025-11 à 2026-03 ne laisse qu'une parcelle à retirer,
  mais Meylan seul en ajoute 334 au passage de 2025-07 à 2025-09.
- Un seuil de 6 % ou de 10 %, ou la contenance cadastrale à la place de la surface calculée, ne l'explique pas non plus.
- Restent inconnus : la liste des 46 communes et le millésime du cadastre de référence.

### Contrôle CNIG des 14 versions

Les archives suivent le standard v2017d. Le contrôle suit la v2024 rev. 2025-06.
Seules les règles valables pour les deux standards sont gardées : 12 règles sont écartées.

| Règles écartées | Raison |
|---|---|
| D06, D08, Z15, Z16 | attributs ajoutés ou rendus obligatoires depuis la v2017 (NOMPROC, NOMRAPP, SYMBOLE, FORMDOMI) |
| P03, I03, P11, S01 | listes changées en v2022, v2024 ou 2025 (géométries par code, pièces des OAP, attributs obligatoires) |
| D09, Z08, Z12 | règles d'interprétation d'UrbaScope, pas du standard |
| L01 | un lien vérifié aujourd'hui ne dit rien de la version déposée |

Les raisons des huit premières viennent du « Suivi du document », page 4 du standard.
Un couple de codes de prescription ou d'information (P02, I02) est faux s'il manque aux listes v2017d et v2024.

Une anomalie est suivie d'une version à l'autre par une clé : règle, couche et géométrie arrondie au centimètre.
Sans géométrie, la clé prend la valeur en cause.
« Corrigée » veut dire absente de la version suivante. L'objet a pu être corrigé, retracé ou supprimé.

| Version | Restantes | Apparues | Corrigées |
|---|---:|---:|---:|
| 02/07/2021 | 1 | 1 | 0 |
| 16/12/2022 | 139 | 139 | 1 |
| 15/01/2025 | 2 844 | 2 840 | 135 |
| 26/09/2025 | 48 | 6 | 2 803 |
| 15/09/2026 | 45 | 0 | 8 |

Le pic de janvier 2025 a une cause unique. DATAPPRO porte la date de la modification n°2 (20240705).
IDURBA et le nom des fichiers portent la date du dépôt. D'où D02 une fois et Z11 sur 2 779 zones.
Les archives de 2020, 2021 et avril 2022 n'ont pas de prescriptions : leurs anomalies de prescription apparaissent en décembre 2022.
Le contrôle prend 1,5 à 2 minutes par version. Ses lignes sont copiées dans `planif.memoire_anomalie`,
puis retirées des tables du contrôle courant.

### Annoncé et constaté, modification n°3

La notice comparée est celle du projet soumis à enquête publique (fichiers du 01/08/2024).
Le dossier approuvé le 26/09/2025 n'est pas en ligne. Le projet a pu changer après l'enquête.

1. Tous les points des trois communes pilotes sont relus à la main : Grenoble, Meylan, Vaulnaveys-le-Haut.
   Le volume 2 aussi : ses points ne changent que la légende du plan A pour ces communes.
2. Chaque couple de zones annoncé est recopié avec sa page dans `ref/plui/modification3_annonce.csv`.
   Les parcelles citées par la notice sont recopiées aussi.
3. Le rapprochement se fait sur le passage du 11/07/2025 au 26/09/2025, par commune et couple de libellés.
4. Les parcelles citées confirment le rapprochement : elles doivent toucher un morceau du même couple.

| Commune | Annoncé et retrouvé | Annoncé et non retrouvé | Constaté et non annoncé |
|---|---:|---:|---:|
| Grenoble | 3 | 0 | 0 |
| Meylan | 11 | 0 | 2 |
| Vaulnaveys-le-Haut | 0 | 0 | 0 |

Les 12 parcelles citées sont toutes touchées par le bon couple. DX94 et AW314 le sont en partie, comme la notice le dit.
MEY-5 annonce environ 16 500 m² ; le morceau constaté fait 16 497 m².

Les deux écarts sont à Meylan. Ils sont à expliquer : un écart ne signale pas une faute.

- UE1 vers UE1î, 16,6 ha. Contigu au secteur MEY-2 d'Inovallée. Le point annonce UE4 vers UE1î, pas les zones UE1.
- UD3 vers UC2a, 414 m², au bord du secteur MEY-8. Aucun point ne cite ce passage.

Le couple UC1a vers UD1 est annoncé par MEY-3 et MEY-4. Le rapprochement par couple ne sépare pas leurs morceaux.

### Et après : autorisations et ventes

Pour chaque passage dont le zonage change et qui porte une procédure de règlement graphique :

- groupe changé : parcelles touchées à plus de 5 % ;
- groupe voisin : parcelles à moins de 300 m d'une parcelle changée, de même type de zone au départ, sans aucune part changée ;
- type de zone : celui de la zone qui contient le point intérieur de la parcelle, à la version de départ ;
- date : celle de la procédure, pas celle du dépôt (05/07/2024 pour la modification n°2) ;
- fenêtres : même durée avant et après, au plus 2 ans, bornée par les données. Une fenêtre de moins d'un an n'est pas mesurée.

Sitadel : autorisations de logements et de locaux localisées à la parcelle, soit 72 % de celles déposées depuis 2020.
DVF : ventes retenues dans l'espace foncier, du 01/01/2021 au 31/12/2025. Une vente sur plusieurs parcelles compte une fois.
Prix médian au m² par type de bien, seulement à partir de 5 ventes dans le groupe et la période.

| Procédure | Autorisations | Ventes |
|---|---|---|
| Modification simplifiée n°1 du 02/07/2021 | 24 mois | non mesurées, 6 mois de données avant |
| Modification n°1 du 16/12/2022 | 24 mois | 23 mois |
| Modification n°2 du 05/07/2024 | 24 mois | 18 mois |
| Modification n°3 du 26/09/2025 | 12 mois | non mesurées, 3 mois de données après |
| Mise en compatibilité du 15/09/2026 | non mesurées | non mesurées |

Les effectifs sont faibles. Exemple, modification n°1, constructibilité en baisse : 2 757 parcelles changées,
13 autorisations avant et 18 après ; 11 223 voisines, 88 puis 63.
Sous 5 autorisations ou 5 ventes sur les parcelles changées, l'espace dit que le groupe est trop petit pour comparer.
Un seul projet peut faire un total de logements : 2 autorisations en portent 94 après la modification n°2.
Ces chiffres ne mesurent pas un effet du zonage : la conjoncture, les projets en cours et la taille des groupes jouent.

Les classes « passage en zone agricole ou naturelle » et « ouverture à l'urbanisation » renvoient à l'espace sobriété foncière.

### Comparer deux versions dans QGIS

Le script `qgis/comparer_versions_plu.py` reprend les étapes de la zone changée, pour deux couches ZONE_URBA quelconques.
Entrées : deux couches de polygones, le champ du libellé, la surface minimale (50 m²) et la largeur minimale (2 m).
Sorties : une couche des morceaux changés et un CSV par couple de libellés.

| Test | Résultat | Attendu |
|---|---:|---:|
| PLUi de la Métropole, 22/04/2022 au 16/12/2022 | 274,8 ha, 168 morceaux | 274,8 ha par le calcul SQL |
| PLU de Voiron, 19/04/2023 au 24/04/2024 | 693,5 ha | révision (NOMPROC R) : les zones Ne disparaissent |
| PLU de Voiron, 10/02/2025 au 01/04/2026 | 0 ha | zonage identique |

Les sommes par couple de libellés sont les mêmes qu'en SQL sur le test de la Métropole.
L'archive de Voiron de 2019 contient une géométrie invalide : le script ne refuse pas la couche, il répare chaque zone avant le croisement.

### Limites

- La comparaison porte sur le zonage. Les prescriptions sont chargées, pas encore comparées.
- Les typezones de certaines versions sont incohérents avec le libellé : A(AUs), A(N), AU(U), UD3(AUc).
  La classe suit le typezone publié.
- Une archive contient un jugement du tribunal administratif. Il n'est ni chargé ni affiché.

## Espace 1, explorateur PLUi

### Part de surface par zone

Pour chaque parcelle, on calcule l'intersection avec chaque zone du PLUi (`sql/50_derives.sql`).
La part vaut la surface de l'intersection divisée par la surface calculée de la parcelle.

Seuil : les contacts de moins de 0,5 m² sont ignorés.
Raison : le zonage est dessiné sur un état du cadastre plus ancien que le millésime Etalab 2026-09-01. Les deux bords ne coïncident pas au centimètre.

Mesure : 177 040 couples parcelle et zone pour 163 857 parcelles. La somme des parts dépasse 1,01 sur aucune parcelle. 112 parcelles ne touchent aucune zone (bord du territoire ou lacunes du zonage).

### Prescriptions et servitudes sur une parcelle

Une prescription surfacique compte si elle couvre au moins 1 m² de la parcelle. Une prescription linéaire compte si elle y passe sur au moins 0,5 m. Une prescription ponctuelle compte si elle est dans la parcelle ou sur son bord.
Les servitudes suivent la règle des surfaces (1 m²).

### Commune de rattachement d'une zone

Le flux du GPU laisse `zone_urba.insee` vide. Une zone est rattachée à la commune qui en porte la plus grande surface. Ce rattachement sert au filtre par commune de la carte.

### Contenance et surface calculée

La fiche donne les deux valeurs. La contenance vient du cadastre et fait foi pour la DGFiP. La surface calculée vient de la géométrie Etalab. L'écart est souvent de quelques pour cent : par exemple 2 436 m² et 2 511 m² pour la parcelle 38185000AB0012.

### Limites

- Le flux WFS ne contient aucun objet d'information (`info_surf`, `info_lin`, `info_pct`). La fiche n'en affiche donc pas.
- Les servitudes sont celles publiées sur le GPU. Une servitude absente du GPU n'apparaît pas.
- Les liens vers le règlement sont ceux fournis par la Métropole dans `urlfic`. Ils ne sont pas vérifiés à chaque chargement.

## Espace 2, contrôle CNIG

### Référence

Le contrôle suit le standard CNIG PLU v2024 rev. 2025-06 du 24/06/2025. Chaque règle de `planif.regle` cite sa section et sa page.
Les listes de codes viennent du PDF de cette version. Le registre CNIG 2026-08 sert aux libellés seulement.
Exemple : le registre ajoute les codes FORMDOMI 0504 et 0505, absents du PDF 2025-06. Ils sont refusés.

### Fonction de contrôle

`planif.controler(jeu, schema)` lit un schéma qui a la structure de `planif`. Le même code contrôle le PLUi chargé, la sortie de la migration et le jeu de test.
Chaque anomalie porte la règle, la couche, l'objet, la valeur en cause, un message et la commune.
Une anomalie sans géométrie (document, structure) ne porte pas de commune.

### Seuils et tolérances

| Règle | Seuil | Raison |
|---|---|---|
| Z04 recouvrement | plus de 1 m² | les arrondis de coordonnées créent des recouvrements de quelques centimètres carrés |
| Z05 trou | plus de 1 m² | même raison |
| Z08 écart à la limite communale | plus de 1 m² et plus de 2 m de large | le cadastre et le zonage ne tombent pas toujours au même sommet |
| P13 prescription hors emprise | plus de 1 m de débord | même raison |

Z08 prend la limite communale du cadastre Etalab, car le PLUi est saisi sur le plan cadastral (TYPEREF 01).
Avec ADMIN EXPRESS, la règle trouvait 652 écarts. Avec le cadastre, elle en trouve 407, dont 389 dans les vides du cadastre entre communes.
Ces vides suivent les cours d'eau non cadastrés et totalisent 69 ha. Le zonage doit les couvrir : ils sont comblés avant le calcul.
Il reste 18 écarts, tous sur la limite extérieure de la Métropole. Ils sont classés en information.

### Règles systématiques

Une règle qui touche chaque objet d'une couche est dite systématique (Z06, Z12 et P06 sur le PLUi).
La carte ne recopie pas ces 27 000 géométries : elle souligne la couche en tirets. Les exports les gardent toutes.

### Liens

La règle L01 interroge chaque adresse distincte une fois, avec 0,5 s entre deux requêtes. Le résultat est gardé 7 jours.
HEAD est essayé d'abord, puis GET si le serveur refuse HEAD.

### Attribut absent ou vide

Le flux WFS du GPU publie toutes les colonnes de toutes les versions du standard. Une colonne absente du fichier déposé y paraît nulle.
La règle S01 signale une colonne nulle sur toute une couche, sans trancher entre « absente » et « jamais renseignée ».
Une chaîne vide, elle, prouve que la colonne existe : c'est le cas de LIB_IDZONE et LIB_IDPSC (Z06, P06).

### Migration vers la v2024 rev. 2025-06

`planif.migrer(source, cible)` écrit une copie. La source n'est jamais modifiée.
La table `planif.migration_regle` décrit les 15 correspondances. Chacune a un traitement :
- automatique : transformation sûre, par exemple MC2 devient MEC2 ;
- supprimé : attribut retiré du standard, valeur gardée au journal si elle n'était pas nulle ;
- ambigu : valeur conservée, cas signalé avec une proposition ;
- à compléter : attribut sans source, laissé vide.

Le seul code de prescription du PLUi dont le sens change est 18-05 : depuis la v2024, il exclut les OAP de trame verte et bleue (18-15).
Les 586 objets 18-05 restent en 18-05 et passent « ambigus ».

### Jeu de test

`tests/jeux/jeu_controle.sql` construit deux jeux fictifs sur la commune de Vaulnaveys-le-Haut.
Le jeu propre ne déclenche aucune règle. Le jeu d'erreurs déclenche chaque règle une fois, sur l'objet prévu.

### Limites

- Le contrôle lit le flux WFS, pas l'archive déposée. L'arborescence des fichiers n'est pas contrôlée.
- La comparaison chiffrée avec le validateur du GPU (ignf/validator) n'est pas faite : son modèle 2024 n'était pas téléchargeable le 23/12/2026.
- Le code 56-00, annoncé dans l'historique de la révision 2025, n'apparaît ni dans les tables du standard ni dans le registre. Il n'est pas chargé.
- Les couches d'information sont vides dans le flux. Leurs règles ne sont vérifiées que sur le jeu de test.

## Espace 3, foncier

### Prix DVF

Source : DVF géolocalisées d'Etalab, mutations du 04/01/2021 au 31/12/2025, 49 communes.
Une mutation compte une fois. Ses lignes partagent la même valeur foncière, qui n'est jamais sommée.
Chaque mutation reçoit une typologie :

| Typologie | Règle |
|---|---|
| Maison | une maison, sans appartement ni local d'activité |
| Appartement ancien | un appartement, sans maison ni local d'activité, hors VEFA |
| Appartement neuf | même règle, nature « Vente en l'état futur d'achèvement » |
| Terrain à bâtir | aucun local, toutes les lignes de terrain en nature de culture AB |
| Autre | tout le reste : non suivi |

Motifs d'exclusion, dans cet ordre : plusieurs logements (vente en bloc), local d'activité, échange ou adjudication, plusieurs dispositions, valeur absente, surface bâtie inférieure à 9 m², terrain inférieur à 50 m². Enfin, les prix au m² hors du 1er et du 99e centile de chaque typologie sont écartés.
Le prix au m² rapporte la valeur foncière à la surface bâtie, ou à la surface de terrain pour un terrain à bâtir. Les dépendances vendues avec le bien restent dans le prix.
Résultat : 25 783 appartements anciens, 2 482 neufs, 5 109 maisons et 590 terrains à bâtir retenus sur cinq ans.

Le type de zone d'une vente est celui de la zone dominante de sa parcelle de référence : la parcelle du logement, sinon la plus grande parcelle de terrain.
Une parcelle redécoupée depuis la vente n'existe plus dans le cadastre : 340 ventes retenues restent sans zone.
En zone A et N, la nature AB couvre surtout des terrains agricoles : la médiane des terrains à bâtir y vaut 2 €/m² en zone A. Elle est affichée telle quelle, avec un avertissement.

### Secret statistique

Un groupe compte au moins 5 ventes, sinon il n'est pas diffusé. La règle est appliquée dans la base, dans `foncier.dvf_prix` et dans la fonction `diffusion.dvf_secteur`.
Le rôle `urba_lecteur` ne lit pas les tables de ventes. Un test le vérifie.
Seules la médiane du prix au m² et la médiane de surface sont diffusées. Ni minimum, ni maximum, ni liste.
Pour un secteur dessiné, la médiane est arrondie à 10 €/m² et le secteur fait au moins 1 ha. Ces deux bornes réduisent le risque de déduire une vente par différence entre deux secteurs voisins. Elles ne le suppriment pas.

### Classes de la carte des prix

Classes en quintiles des médianes communales, arrondis à 10 €/m². Chaque classe regroupe un cinquième des communes renseignées.
La carte représente une médiane, pas un effectif : la règle « pas d'aplat sur un nombre brut » est respectée.
Les communes à moins de 5 ventes sont hachurées. La palette PuBu de ColorBrewer reste lisible par les daltoniens.

### Potentiel foncier

La méthode suit les étapes des gisements fonciers du Cerema (fiche UrbanSIMUL), en version simplifiée, par parcelle cadastrale.

1. Zone dominante de la parcelle. Seules U, AUc et AUs sont étudiées. A et N sont toujours écartées.
2. Surface bâtie : somme des intersections avec les bâtiments de la BD TOPO.
3. Pente moyenne : pente en pourcentage calculée par GDAL sur le RGE ALTI rééchantillonné à 5 m, moyenne des pixels de la parcelle. 5 459 parcelles plus petites qu'un pixel n'ont pas de pente.
4. Largeur utile : diamètre du plus grand cercle inscrit dans la parcelle.
5. Emprise dominante de la BD TOPO : parc ou espace public, équipement, parking, cimetière. Les emprises d'une même catégorie sont fusionnées avant le calcul.
6. Effets du PLUi, fusionnés par effet : inconstructible (EBC 01, 02-01, 07-03), emplacement réservé (05), OAP (18 sauf 18-05), paysage ou continuité écologique (07-02, 07-04, 25).
7. Servitudes : risque (PM1, PM2, PM3) et patrimoine (AC1, AC2, AC4).

| Seuil par défaut | Valeur | Origine |
|---|---|---|
| Surface minimale | 400 m² | Cerema, JNDF 2025 : 65 % des logements des tissus denses sont sur moins de 400 m² |
| Part bâtie maximale | 5 % | Hypothèse UrbaScope : absorbe abris et annexes |
| Pente moyenne maximale | 20 % | Hypothèse UrbaScope, sans seuil officiel |
| Largeur utile minimale | 10 m | Hypothèse UrbaScope : sous ce seuil, bande, chemin ou délaissé |
| Zones | U et AUc | AUs demande une évolution du PLUi avant construction |
| Exclusions | parc, équipement, parking, cimetière (plus de la moitié de la parcelle), inconstructible (plus de la moitié), emplacement réservé, parcelle trouée | Classement UrbaScope |

Chaque critère se règle dans l'interface. Un critère d'exclusion décoché devient un point de vigilance.
Avec les seuils par défaut : 7 049 parcelles et 1 305 ha, à vérifier.
La vue `diffusion.parcelle_candidate` borne la diffusion : 150 m² au moins, moins de 30 % bâti. Elle compte 53 690 parcelles.
L'API et la carte appliquent la même règle. Un fichier de cas commun (`tests/jeux/potentiel_cas.json`) la teste des deux côtés.

### Choix faits sur les données du PLUi

Les périmètres 18-05 (OAP patrimoniales, architecturales et écologiques) touchent toutes les parcelles U et AU. Un signalement ne distinguerait aucune parcelle : ils sont ignorés.
Les servitudes PM1 couvrent plus de 95 % du territoire de 18 communes sur 49. Elles restent un critère réglable, mais ne colorent pas la carte.

### Comparaison de secteurs

Deux contours dessinés avec Terra Draw, contrôlés par l'API : polygone simple, de 4 à 2 000 sommets, de 1 ha à 100 km², dans la région grenobloise.
Indicateurs : surface, parts de zonage, nombre et emprise des bâtiments, hauteur médiane, potentiel avec les seuils courants, prix médians.
En démo, seul le potentiel est calculé, dans le navigateur, à partir d'un point par parcelle candidate.

### Limites

- Une parcelle n'est pas une unité foncière. Les fichiers fonciers, qui regroupent les parcelles d'un même propriétaire, ne sont pas ouverts.
- Les espaces communs d'un ensemble collectif restent en partie retenus, quand ils ne sont pas troués. Le RNIC ne renseigne la parcelle que pour 65 % des copropriétés, d'après le Cerema.
- Le jardin d'une maison, sur sa propre parcelle, peut sortir comme potentiel.
- La division d'un terrain bâti n'est pas repérée.
- Le règlement de chaque zone n'est pas lu : hauteur, emprise au sol et reculs.
- La BD TOPO peut manquer un bâtiment récent.
- La pente moyenne masque un terrain plat au pied d'une falaise.

## Espace 4, droit des sols

### Autorisations Sitadel

Le SDES publie la liste des autorisations d'urbanisme par l'API DiDo. Quatre fichiers sont lus : logements, locaux, aménager, démolir.
La requête filtre le département 38 et les 49 communes. Elle ne demande que les colonnes utiles.
Le demandeur, son SIREN, le numéro de dossier et l'adresse ne sont jamais demandés.
La date retenue est la date réelle d'autorisation. Les autorisations annulées (état 4) restent dans les totaux. Elles sont aussi comptées à part.

### Localisation

Sitadel donne la section et le numéro de parcelle au dépôt, sans préfixe et parfois avec des zéros de tête.
La comparaison se fait sans les zéros. Trois niveaux en sortent :

| Fichier | Parcelle | Section seule | Commune seule |
|---|---|---|---|
| Logements | 2 784 (52,7 %) | 2 226 (42,1 %) | 276 (5,2 %) |
| Locaux | 2 000 (77,7 %) | 498 (19,3 %) | 77 (3,0 %) |
| Aménager | 109 (25,2 %) | 298 (68,8 %) | 26 (6,0 %) |
| Démolir | 358 (66,3 %) | 166 (30,7 %) | 16 (3,0 %) |

Une construction neuve divise souvent la parcelle. L'ancien numéro disparaît alors du cadastre actuel.
Le rattachement à la parcelle passe de 42 % des logements autorisés en 2013 à 82 % en 2026.
Il atteint 79 % pour les travaux sur l'existant, 46 % pour les constructions neuves.
Une autorisation localisée à la section est placée en un point intérieur à la section.

### Grille de 200 m

La carte agrège les autorisations par carreau de 200 m en Lambert 93, par année et par type.
Elle ne montre ni adresse, ni référence cadastrale, ni numéro. Un carreau peut ne compter qu'une autorisation.
Les autorisations localisées à la commune seule ne sont pas sur la carte. Elles restent dans les tableaux par commune.
La surface du cercle suit la valeur : le rayon suit sa racine carrée.

### Dossiers d'instruction fictifs

Les dossiers d'instruction réels contiennent des données personnelles et ne sont pas ouverts.
400 dossiers sont générés avec une graine fixe (2026). Seule la parcelle support existe.
Chaque numéro porte un X à la place du numéro d'ordre réel, par exemple `DP 038 229 26 X0002`.
Les parcelles sont tirées parmi les parcelles en zone U ou AU. Les types suivent une répartition fixée à la main : DP 45 %, PCMI 20 %, PC 20 %, PD 10 %, PA 5 %.
Cette répartition est une hypothèse de démonstration, pas une statistique.

Le délai de droit commun suit l'article R423-23 du code de l'urbanisme : DP 1 mois, PCMI et PD 2 mois, PC et PA 3 mois.
Il est majoré d'un mois aux abords d'un monument historique (AC1) et en site patrimonial remarquable (AC4), article R423-24.
Le délai court à partir du dossier complet. Un dossier incomplet n'a pas de date limite.
Les consultations dépendent des servitudes de la parcelle : ABF pour AC1, AC2 et AC4, service des risques pour PM1, gestionnaires de réseau pour I4 et T1.
Les jours restants sont comptés à la date de génération. Un dossier en cours au-delà de sa date limite est signalé : le silence vaut en général décision tacite.

### Fiche de renseignements

La fiche reprend le zonage, les prescriptions et les servitudes de la fiche parcelle de l'espace 1.
Des alertes s'y ajoutent, par catégorie de servitude et par code de prescription CNIG.
Les mêmes règles servent à l'API et à la carte : `GET /ads/regles` et le jeu `tests/jeux/alertes_cas.json`.
La fiche n'a pas la valeur d'un certificat d'urbanisme.

### Limites

- Sitadel publie les autorisations, pas les refus ni les dossiers en cours.
- Le millésime 2026-11 s'arrête en octobre 2026. L'année 2026 est incomplète.
- Avant 2024, l'ouverture de chantier manque pour 30 % des logements, 47 % des locaux et toutes les démolitions. L'achèvement manque pour plus de 60 %. La carte s'en tient à l'autorisation.
- La zone d'opération (lotissement, ZAC) est trop peu renseignée pour être exploitée.
- Les dossiers fictifs ne reproduisent ni la charge réelle d'un service ni les délais réels.
- Le changement de statut d'un dossier n'est pas proposé ici : il demande les rôles de l'espace 6.

## Espace 5, sobriété foncière

### Consommation d'espaces

Le Cerema mesure la consommation d'espaces naturels, agricoles et forestiers (NAF) à partir des fichiers fonciers.
Une parcelle compte quand sa nature de culture passe de NAF à urbanisé. C'est une mesure fiscale, pas une photo-interprétation.
Chaque flux annuel va du 1er janvier au 1er janvier suivant : l'année 2011 du tableau couvre 2011.
Six destinations : habitat, activité, mixte, routes, voies ferrées, inconnue.
La densification d'un terrain déjà urbanisé n'est pas comptée. Grenoble consomme donc peu, alors qu'elle construit beaucoup.

Le fichier donne des m², alors que le dictionnaire annonce des hectares. La preuve : la part publiée `artcom1125` vaut 100 × `naf11art25` / `surfcom2025` avec des m², à 0,06 point près.
Avec des hectares, Grenoble aurait consommé 959 % de sa surface. Le contrôle est automatisé.
La somme des flux annuels redonne les totaux publiés (344,1 ha pour 2011-2021, 111,0 ha pour 2021-2025).

### Trajectoire indicative

La loi Climat et résilience fixe une réduction de moitié sur 2021-2031, par rapport à 2011-2021 (article 191).
Cet objectif national est décliné par le SRADDET, puis le SCoT, puis le PLUi (article 194). L'enveloppe d'une commune n'est donc pas la moitié de sa propre consommation.
UrbaScope montre une trajectoire indicative : la moitié de la consommation 2011-2021 de chaque commune, au moins un hectare (loi du 20 juillet 2023).
Les 49 communes sont couvertes par le PLUi : la garantie d'un hectare s'applique à toutes. Elle joue pour 10 d'entre elles.
L'enveloppe de la métropole est la moitié de sa consommation 2011-2021 : 172,1 ha. La somme des enveloppes communales fait 177,0 ha, à cause de la garantie.
Au 1er janvier 2025, après 4 années sur 10, la métropole a consommé 64 % de son enveloppe indicative. 8 communes en ont consommé 100 % ou plus.

Classes de la carte : moins de 40 %, 40 à 70 %, 70 à 100 %, 100 % et plus. Le seuil de 40 % est le rythme régulier après 4 ans sur 10.

### Habitants et logements

Les recensements 2012 et 2023 de l'INSEE encadrent les flux du Cerema du 1er janvier 2012 au 1er janvier 2023.
Sur la métropole, la population gagne 10 634 habitants. Le parc gagne 26 592 logements, dont 7 733 vacants de plus.
Le ratio « m² d'habitat consommés par logement supplémentaire » n'est calculé que si le parc augmente.
Il mêle extension et renouvellement : un logement construit par démolition ou division ne consomme pas d'espace NAF.
Les logements autorisés de Sitadel (2021 à 2024, hors annulations) donnent un repère sur la période en cours.

### Limites

- L'enveloppe légale de chaque commune, fixée par le SRADDET Auvergne-Rhône-Alpes et le SCoT de la région grenobloise, n'est pas chargée.
- Les textes de loi ont été lus sur des pages de l'ANIL, du Sénat et d'un site spécialisé, pas sur Légifrance.
- Le millésime 2025 du Cerema s'arrête au 1er janvier 2025.
- La destination « inconnue » n'est pas définie par le dictionnaire du Cerema.
- L'artificialisation nette, objectif de la période après 2031, n'est pas traitée.

## Volet droit de l'urbanisme, fiche parcelle

L'API rend les faits de la parcelle. L'interface calcule l'avis avec une seule fonction testée (`evaluer`).
L'avis prend la valeur la plus grave des raisons : défavorable, puis à vérifier, puis sous conditions.

### Bloc A, règles du PLUi

- Effet de chaque type de prescription : `ref/plui/effets_prescriptions.csv`, lu dans le règlement.
- Page du règlement : par identifiant (emplacements réservés), par catégorie (patrimoine), sinon par le sommaire.
- 50 prescriptions restent sans page : 41 en 16-01, 8 en 19-00, 1 servitude SL_1_POI absente du tome 6.1.
- Logement neuf : article 1.1 des 48 règlements de zone, transcrit dans `ref/plui/zones_logement.csv`.
- Une zone ou une prescription sous 5 % de la parcelle ne décide pas seule de l'avis.
  Mesure du 29/12/2026 sur les 49 communes : sous 5 %, la bande de zone a une largeur médiane de 0,11 m,
  et 76 % des 6 726 bandes font moins de 1 m. Ce sont des écarts de calage entre PLUi et cadastre.
  Entre 5 % et 95 %, la largeur médiane est de 9,9 m : la parcelle est vraiment partagée.
  La largeur est estimée par 2 × surface / périmètre de la bande.
- Une prescription « interdit » sur 99 % de la parcelle ou plus la couvre entière : le reste tient du même calage.
- Règles générales : les unités de l'OAP paysage et biodiversité (18-05) et les secteurs de stationnement (44-00)
  couvrent 100 % des parcelles (test `test_regles_generales_couvrent_tout`). Comme le règlement de zone,
  elles s'appliquent partout et ne distinguent pas une parcelle. Elles restent au bloc A sans abaisser l'avis.
  L'OAP qualité de l'air porte aussi le code 18-05, mais ne couvre que 0,5 % des parcelles : elle compte.
  Avant ce choix, aucune parcelle pilote n'était favorable pour une maison.
- Zones AUc : les 12 règlements AUc lus le 29/12/2026 admettent les constructions dans une opération
  d'aménagement d'ensemble compatible avec l'OAP sectorielle (article 2.1). Avis « sous conditions » pour une maison
  ou une division. L'extension de l'existant y est souvent admise hors opération (AUD2) : « à vérifier ».
- Libellés : le PLUi publie certaines valeurs sans leur objet (« 17m » en 39-02, « 3m » en 15-01 et 15-03).
  La fiche ajoute le nom tiré du libellé CNIG du code : « Hauteur maximale : 17 m ».
- Doublons : les objets de même code, même effet et même libellé forment une ligne. L'avis du groupe est celui
  de l'objet surfacique le plus étendu, qui est aussi le plus sévère. Les servitudes d'une même catégorie et d'un
  même type d'assiette font une ligne ; deux PPR distincts restent séparés. Un SIS publié en plusieurs objets
  de même nom compte une fois.

### Répartition des avis sur les communes pilotes

Calcul du 29/12/2026 sur les 23 625 fiches de la démo, avec la fonction `evaluer` de l'interface.
Avant : enveloppes PM1 seules. Après : zonage des PPRN croisé à Grenoble et Meylan.

| Projet | Favorable | Sous conditions | À vérifier | Défavorable |
|---|---|---|---|---|
| Maison, avant | 634 | 955 | 16 740 | 5 296 |
| Maison, après | 634 | 13 819 | 3 533 | 5 639 |
| Extension, avant | 634 | 2 594 | 19 738 | 659 |
| Extension, après | 634 | 16 480 | 5 782 | 729 |
| Division, avant | 634 | 955 | 21 479 | 557 |
| Division, après | 634 | 13 819 | 7 240 | 1 932 |

- Maison, « à vérifier » : Grenoble passe de 11 121 à 1 117, Meylan de 4 297 à 1 094. Vaulnaveys-le-Haut ne change pas.
- Raisons des avis restés « à vérifier » à Grenoble et Meylan : parcelle en limite de zone d'un PPRN (2 074),
  parcelles sans zone du PLUi (63), secteurs d'information sur les sols (52), zones violettes BT de Meylan (25), enveloppe PM1 d'un autre plan (14).
- Grenoble n'a aucun avis favorable : presque toute la ville est en zone bleue d'un PPRI, constructible sous prescriptions.
- Une division compte comme un projet nouveau, comme pour les PPRT : en zone rouge, elle est défavorable.
- Vaulnaveys-le-Haut : 1 884 parcelles sur 4 878 dans une enveloppe PM1. Les 634 avis favorables y sont tous.
- Avis défavorables pour une maison avant le croisement, par première raison : zones N (1 800) et A (1 470),
  zones U qui interdisent le logement neuf (1 557), emplacements réservés (426), zones AUs (26), espaces boisés classés (15).
  Le croisement en ajoute 343, tous en zone rouge d'un PPRN.

### En tête de la fiche

- L'avis, puis les trois raisons les plus graves (« points décisifs »).
- « Ce qu'il reste à vérifier » : autres raisons « à vérifier », servitudes sans périmètre publié,
  géométries fictives, droits de préemption que l'atlas ne tranche pas.
- Le détail des blocs A à F est replié.

### Bloc B, servitudes d'utilité publique

- Assiettes, générateurs, actes et gestionnaires viennent du flux `wfs_sup` du GPU.
- Les partitions nationales et régionales sont lues avec celles de l'Isère.
- Sur les 49 communes, 10 catégories ont une assiette : A4, AC1, AC2, AC3, AC4, I4, PM1, PM2, PM3, T1.
- Publiées ailleurs mais hors des 49 communes : A9, PT1, PT2, T5, I1 (Isère), I3 (région), EL3, EL10 (France).
- L'annexe 1A1 du PLUi cite 28 catégories. Les 18 autres n'ont pas de périmètre dans les données publiées.
- Pour chaque commune, la fiche liste les catégories citées par l'annexe 1A1 et absentes des données.
- Ces catégories ne changent pas l'avis : elles renvoient aux plans de l'annexe 1B.
  Sinon presque toutes les parcelles seraient « à vérifier » pour PT3, citée dans 33 communes.
- Sans assiette sur la parcelle, la fiche écrit « aucune servitude trouvée dans les données publiées ».
- Du gestionnaire, on garde le nom de l'organisme. Le correspondant, le téléphone et le courriel ne sont pas chargés.

Effet de chaque catégorie (`ref/sup/effets_sup.csv`) :

- Le résumé reprend le titre officiel de l'annexe 1A1, ou un passage cité du règlement.
- AC2 : avis simple de l'ABF en site inscrit, avis conforme pour une démolition (tome 1.3, page 45 du PDF).
- AC4 : conformité aux règles du SPR (tome 1.1, page 19 du PDF).
- AC1 : dans le SPR de Grenoble, le périmètre des abords ne s'applique pas (annexe 1A1, page 9).
  Le monument lui-même reste protégé.
- PM1 et PM3 : l'assiette est l'enveloppe du plan. Elle ne dit pas si l'on peut construire : « à vérifier ».
- Les autres catégories donnent « sous conditions » : la règle précise est dans l'acte, lié depuis la fiche.

Écarts relevés dans les données :

- L'assiette A4 a une géométrie fictive : elle couvre tout le département. La fiche ne la compte pas.
  L'annexe 1A1 dit aussi que l'A4 n'est pas reportée sur les plans.
- Les générateurs AC3 portent le type « Parc National ». L'annexe 1A1 classe l'AC3 en réserves naturelles.
  Les trois sites sont l'étang de Haute-Jarrie, les Isles du Drac et le lac Luitel.
- Le lac Luitel touche Vaulnaveys-le-Haut. L'annexe 1A1 ne cite pas cette commune pour l'AC3.
- AC2 : classé ou inscrit se lit dans l'identifiant du générateur (SC, SI), abréviations de l'annexe 1A1.
- La recherche des communes citées dans l'annexe 1A1 se fait sur le texte : une commune citée en passage compte.

### Limites

- Les articles de loi des servitudes viennent de l'annexe 1A1. Ils n'ont pas été relus sur Légifrance.
- L'effet d'une servitude dépend de son acte. La fiche ne lit pas les actes.

### Bloc C, droit de préemption

Les couches `wfs_du:info_*` du GPU sont vides pour le PLUi. Ce vide ne dit pas qu'il n'y a pas de DPU.
Les sources sont la notice 5A et l'atlas 5B du PLUi, mise à jour n°8 du 5 mars 2026.

Notice 5A, transcrite dans `ref/preemption/notice_5A_20260305.csv` (62 lignes) :

- DPU simple sur les zones U et AU de toutes les communes (page 3).
- DPU sur les périmètres de protection rapprochée des captages, dans 22 communes (27/09/2024).
- DPU renforcé par secteur, dans 22 communes. ZAD : Domène, Échirolles, La Tronche.

Calage de l'atlas (242 planches, images à 150 dpi, échelle 1/5 000, 0,846 m par pixel) :

- Calage grossier : corrélation du bâti de la planche avec le bâti de la BD TOPO, pas de 2 m.
- Calage fin : distance des traits fins gris (limites de parcelles) au cadastre Etalab.
- Erreur mesurée : décalage résiduel par carreau de 200 m. Une planche est calée si 5 carreaux au moins
  sont mesurés et si 90 % des écarts sont sous 2 m.
- Résultat : 219 planches calées sur 242. Écart médian moyen 0,50 m. 90 % des écarts sous 1,24 m
  sur la pire planche. Écart maximal 2,51 m.
- Les 23 planches non calées sont des planches de forêt ou de bord, avec trop peu de bâti.

Numérisation :

- DPU renforcé : hachure bleue à 45°, filtre de ligne, fermeture, bords recollés sur le trait du périmètre.
- ZAD : aplat orange. Les taches de moins de 5 000 m² sont des cartouches de nom de commune : écartées.
- DPUR et ZAD ne sont gardés que dans les communes que la notice cite pour ce type.
  Les 22 communes à DPUR de la notice ont toutes un tracé, et aucune autre commune n'en a.
  Les 3 ZAD tracées sont celles de la notice.
- DPU simple : le pointillé de l'atlas est trop fragmenté pour juger une parcelle.
  La fiche applique la règle de la notice : DPU si la parcelle est en zone U ou AU du PLUi en vigueur.
  Le pointillé sert hors des zones U et AU (captages) et comme contrôle (`foncier.preemption_controle_dpu`).
  Hors zones U et AU, moins de 10 % des parcelles portent du pointillé, sauf à Grenoble (42 sur 116).

Situation d'une parcelle (`foncier.parcelle_preemption`) :

- « oui » si le cœur de la parcelle, à 2 m en retrait de ses limites, est dans le périmètre.
- « non » si la parcelle est à plus de 2,5 m du périmètre, au-delà de l'écart maximal mesuré.
- « à vérifier » entre les deux, ou si la parcelle sort des planches calées. La fiche donne alors la page de l'atlas.
- La préemption ne change pas l'avis sur le projet : elle porte sur la vente, pas sur la construction.

Part de chaque commune sur des planches calées : Grenoble 99,98 %, Meylan 84 %, Vaulnaveys-le-Haut 53 %.
Les parties non couvertes sont surtout des forêts et des alpages.

### Bloc D, risques et taxe d'aménagement

Plans de prévention :

- La servitude PM1 ou PM3 du GPU est l'enveloppe du plan. Elle ne dit pas si l'on peut construire.
- La base Gaspar de Géorisques liste les plans de chaque commune et indique si un zonage existe.
- Le zonage réglementaire des PPRT de l'Isère est chargé (DDT de l'Isère). Ses types viennent de Gaspar :
  01 prescriptions hors zone d'aléa, 02 prescriptions, 03 interdiction, 04 interdiction stricte,
  05 délaissement possible, 06 expropriation possible.
- Avis pour une maison ou une division : défavorable si une zone 03 à 06 couvre toute la parcelle ;
  sous conditions si elle n'en couvre qu'une partie ; sous conditions en zone 01 ou 02.
  Extension : défavorable en zone 04 à 06, à vérifier en zone 03. Le lien mène au règlement du PPRT.
- Le WFS du zonage des PPRN de l'Isère répond « Unauthorized ». La DDT publie aussi chaque plan en
  téléchargement simple (Atom Géo-IDE), référencé sur data.gouv.fr. Ce canal est lu pour trois plans :
  PPRI Isère amont, PPRI Drac aval et PPRN de Meylan (`etl/python/pprn.py`).
  Ailleurs, l'avis reste « à vérifier » dans l'enveloppe, avec un lien vers les annexes 1D et 1E du PLUi.

#### Zonage des PPRN de Grenoble et Meylan

Le vecteur est celui de la DDT, au standard COVADIS : code de zone et type 01, 02 ou 03.
UrbaScope ne le redessine pas. Il le contrôle contre les plans PDF approuvés, puis le croise avec le cadastre.

Contrôle contre les plans PDF (planches rendues en image, calées sur le vecteur, couleurs comparées pixel à pixel) :

| Plan, planche | Échelle | Pixel | Accord des couleurs |
|---|---|---|---|
| Isère amont, Sud A (Meylan) | 1/10 000 | 1,27 m | 99,76 % sur 9,4 millions de pixels |
| Isère amont, Sud B (Grenoble) | 1/25 000 | 3,175 m | 94,5 % |
| Drac aval, planches 18 à 24 (Grenoble) | 1/5 000 | 1,69 m | 99,38 %, de 98,35 % à 99,89 % par planche |
| PPRN de Meylan | 1/5 000 | plan scanné | interdiction pleine : 99,8 % en zone 03 du vecteur |

- Sur Sud A, 94 % des pixels en désaccord sont à moins de 2,5 m d'une limite, 98,5 % à moins de 3,8 m.
- Sur Sud A, 30 parcelles relues : 20 en cœur de zone, toutes concordantes ; 10 en limite,
  parts concordantes. Deux sont hachurées sur le plan, une est une bande sous la voirie : relues sur vignette.
- Sur Sud B, l'écart vient de l'échelle : la bande rouge le long de l'Isère a quelques pixels de large.
- Sur Meylan, le vecteur met en interdiction une partie de la montagne au nord-ouest, blanche sur le plan cadastral.
  Elle est au-delà de la « limite du report cadastral ». Le plan topographique la colore en rouge.

Croisement avec la parcelle (`foncier.parcelle_pprn`) :

- Les limites de zone suivent l'aléa, pas le parcellaire. On mesure l'écart médian à la limite de parcelle la plus proche.
  Il va de 4,4 m (PPRN de Meylan) à 30,6 m (Isère amont à Grenoble).
  Aucun décalage d'ensemble n'a été trouvé.
- Tolérance par plan et par commune : un demi-millimètre sur la planche opposable, soit 12,5 m au 1/25 000,
  5 m au 1/10 000, 2,5 m au 1/5 000. Une limite tracée à moins de cette distance peut traverser la parcelle.
  Chaque régime trouvé dans la parcelle ou à moins de la tolérance autour est donc « présent ».
- Un régime compte s'il reste quelque chose après une érosion de 0,5 m. Les jointures entre polygones
  voisins ne font pas un régime de plus.
- Hors des zones, aucun des trois règlements ne prescrit rien : la ligne « hors zone » ne donne pas de raison.

Avis :

- Un seul régime présent : la règle de la zone s'applique. Le lien mène à la page du règlement.
- Plusieurs régimes présents : la parcelle est en limite de zone, « à vérifier ». La zone se lit sur le plan au droit du projet.
- Le zonage remplace l'enveloppe PM1 du même plan. Une enveloppe d'un autre plan reste « à vérifier ».
- Règles lues dans les règlements en vigueur (page du PDF dans le lien) :
  - Isère amont : zones bleues sous conditions ; zones rouges : maison et division défavorables,
    extension limitée à une mise aux normes (verticale en BIu), clôture sous conditions.
  - Drac aval : zones Bc sous conditions ; RC5 et RCn4 : logement neuf et extension défavorables ;
    RCn1 à 3 et RCu3 : logement neuf défavorable, extension verticale seulement ; RCu4 : extension défavorable.
  - Meylan : zones bleues sous conditions ; zones rouges : construction neuve défavorable, extension limitée, clôture « à vérifier » ;
    zones violettes BT : « à vérifier », car la réalisation des travaux de protection n'est pas publiée.
  - Toute zone non lue reste « à vérifier ».
- La fiche dit « Zonage vectoriel publié par la DDT de l'Isère ; seul le plan approuvé fait foi. »
- Vaulnaveys-le-Haut : le plan R111-3 de 1990 (Gaspar 38RTM19900007) n'est pas traité. Dans son enveloppe, l'avis reste « à vérifier ».

Autres risques :

- Argiles : la couche `ALEARG_REALISE` n'a pas de champ de classe nommé. Son champ `id` vaut 1, 2 ou 3.
  En 10 points tirés dans les trois valeurs, l'API `/rga` donne la même classe : 1 faible, 2 moyenne, 3 forte.
  Hors des polygones, l'API ne rend rien. La fiche dit alors « hors des zones exposées cartographiées ».
- Secteurs d'information sur les sols : une parcelle touchée donne « à vérifier » pour un projet de construction.
- Séisme et radon : valeur de la commune, affichée sans effet sur l'avis.
- Argiles, séisme et radon ne changent pas l'avis : ils fixent des règles de construction, pas un droit à construire.

Taxe d'aménagement :

- Taux de la Métropole (SIREN 200040715) : 5 % dans chaque commune, majorés par parcelle ou par section
  dans certains secteurs (6 à 20 %). Trois sections de Grenoble (HV, HR, HO) ont un taux de 17 % sans numéro de parcelle.
- Taux du département de l'Isère (SIREN 223800012) : 2,5 % depuis le 01/01/2022.
- Taux retenu : la délibération la plus récente entrée en vigueur, au niveau de la parcelle, sinon de la section,
  sinon de la commune. Le jeu ne contient pas encore de taux 2027 pour la Métropole.
- 30 lignes de 2026 citent une parcelle absente du cadastre chargé : leur taux n'est pas reporté.
- Exemple : maison de 120 m² en résidence principale, valeur 2026 de 892 € par m², abattement de 50 %
  sur les 100 premiers m² (service-public.gouv.fr). Base 62 440 €. À 5 % et 2,5 % : 3 122 € et 1 561 €.

### Bloc E, autorisation à prévoir

Sources des règles :

- Maison : permis de construire au-delà de 20 m² (F1986). Architecte au-delà de 150 m² de surface de plancher (F20568).
- Extension (F36777) : en zone urbaine, déclaration jusqu'à 20 m² ; de 20 à 40 m², déclaration si le total reste sous 150 m² ;
  au-delà de 40 m², permis. Hors zone urbaine, permis au-delà de 20 m².
- La zone urbaine est celle du PLUi : la fiche retient les zones U si elles couvrent au moins la moitié de la parcelle.
- Division (F37932) : déclaration pour détacher des lots à bâtir, permis d'aménager pour un lotissement avec voies communes.
  En secteur protégé, la page cite un changement du 28/09/2026 (décret n° 2026-674) et reste incohérente : la fiche dit « à vérifier ».
- Démolition : permis de démolir pour un élément de patrimoine protégé par le PLUi (tome 1.3, pages 7 et 12).
  Sans protection repérée, la fiche dit « à vérifier en mairie ». La page F1987 n'existait plus le 28/12/2026.
- Clôture (F3131) : en principe aucune formalité. Déclaration en secteur protégé, dans un secteur délimité par le PLU, ou pour un mur de 2 m ou plus.

Architecte des Bâtiments de France :

- Signalé si la parcelle touche une servitude AC1, AC2 ou AC4 à géométrie réelle.
- Site inscrit : avis simple, avis conforme pour une démolition (tome 1.3, page 45). Ailleurs, la consultation est dite « à confirmer ».

Autorisations voisines :

- Sitadel, agrégé par carreau de 200 m (décision 013). La fiche somme les 9 carreaux autour de la parcelle, sur 5 ans.
- Aucun nom, aucune adresse, aucun numéro de dossier.

Limites :

- Les articles du Code de l'urbanisme sont ceux que citent service-public.gouv.fr et le tome 1.3.
  Légifrance a refusé la lecture automatique (403) le 28/12/2026 : ils n'ont pas été relus.
- La fiche ne connaît ni la surface du projet ni sa hauteur. Elle donne les seuils, pas la réponse.
- Les délibérations communales qui imposent une déclaration pour les clôtures ou le permis de démolir ne sont pas dans les données chargées.

### Bloc F, ce qui a changé

Versions comparées :

- Archives CNIG du GPU du 05/03/2026 et du 15/09/2026, chargées telles que déposées.
- Le WFS ne sert que la version en vigueur : les archives sont la seule trace de la version précédente.
- Un libellé du DBF est coupé à 254 octets au milieu d'un caractère. GDAL remplace le caractère coupé.

Méthode :

- Un objet identique dans les deux versions (attributs et sommets) est écarté.
- Un objet de même code et de même tracé dont seuls le libellé ou le lien changent est un changement d'attribut.
  Trois caractères d'écart au plus, casse comprise : correction d'écriture. Au-delà : libellé modifié.
- Les autres objets sont croisés avec les parcelles. Pour chaque parcelle et chaque zone ou prescription,
  la fiche compare la surface couverte avant et après.

Seuil de tracé :

- Entre les deux archives, un objet retracé à l'identique diffère au plus de 0,01 m² : seuls ses sommets sont réécrits.
- Les vrais changements mesurés commencent à 17 000 m² par objet.
- Seuil retenu : 1 m² par parcelle (1 m pour une ligne). Il reste 100 fois au-dessus du bruit et ne perd aucun changement réel.
- Un changement sur moins de 5 % de la parcelle est marqué « en limite », comme au bloc A. Il peut venir du calage entre PLUi et cadastre.

Résultat :

- 384 objets, les deux versions comptées, n'ont pas de jumeau identique dans l'autre version.
  27 paires ne changent que d'attribut. Les autres changent de tracé, ou sont ajoutés ou supprimés.
- Changements de règle : 130 parcelles dans 30 communes, dont 126 sur au moins 5 % de leur surface.
- Corrections d'écriture et liens modifiés seuls : 8 144 parcelles, listées à part.
- Exemples : zone UZ1 passée en AUCRU10, zone humide et secteur de mixité sociale ajoutés,
  hauteur de 14 m supprimée, 102 points de captage et 3 arbres à cavités ajoutés.

Limites :

- La conséquence vient du résumé d'effet du bloc A. Elle ne relit pas le règlement de chaque version.
- Les changements du règlement écrit, sans effet sur le plan, ne sont pas détectés.
- L'avis de la fiche porte sur la version en vigueur. Les changements l'expliquent mais ne le modifient pas.

### Contrôle de la fiche sur 15 parcelles

Méthode (`etl/python/comparer_gpu.py`, 28/12/2026) :

- 15 parcelles choisies pour couvrir les cas : deux zones, zone A, zone N, zone AU, emplacement réservé, PPRT,
  taux de taxe par section, DPUR, règle changée, SIS, plusieurs servitudes, SPR, zone changée.
- Pour chacune, l'API Carto GPU de l'IGN donne les zones, les prescriptions et les servitudes en direct.
  La fiche donne les siennes depuis la base. La parcelle est réduite de 1 m vers l'intérieur pour écarter les contacts de bord.

Résultat :

- Zones : identiques sur les 15 parcelles.
- Prescriptions (codes CNIG) : identiques sur les 15 parcelles, de 2 à 11 codes par parcelle.
- Servitudes (catégories) : identiques sur les 15 parcelles.

Portée et écarts connus :

- L'API Carto et la fiche lisent le même GPU. Le contrôle vérifie le chargement et les croisements, pas le contenu du PLUi.
- Contre les documents approuvés : les pages du règlement sont celles du bloc A ; la préemption est calée sur l'atlas 5B
  (écart médian 0,50 m) ; les taux de taxe viennent de la DGFiP ; le zonage des PPRT vient de la DDT.
- Écarts déjà notés : AC3 typé « Parc National » dans le GPU, « réserves naturelles » dans l'annexe 1A1 ;
  servitude du lac Luitel sur Vaulnaveys-le-Haut, commune que l'annexe 1A1 ne cite pas ;
  zonage des PPRN non servi (avis « à vérifier ») ; articles du Code de l'urbanisme non relus sur Légifrance.
