# Méthodes, seuils et limites

Chaque calcul est fait en Lambert 93 (EPSG:2154). Les surfaces sont donc en mètres carrés réels.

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
