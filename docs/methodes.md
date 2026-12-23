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
