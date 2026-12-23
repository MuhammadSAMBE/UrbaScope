# 009. Un contrôle CNIG paramétré par schéma

Date : 23/12/2026.

Contexte : le contrôle doit tourner sur le PLUi chargé, sur la sortie de la migration, sur un jeu de test et plus tard sur les brouillons de l'espace d'édition.

Décision : les règles sont écrites une fois, dans la fonction SQL `planif.controler(jeu, schema)`. Elle lit n'importe quel schéma qui a la structure de `planif`. Les résultats vont dans `planif.anomalie`, avec le nom du jeu.

Conséquences : un brouillon d'édition pourra être contrôlé avant enregistrement avec les mêmes règles. Le contrôle complet du PLUi prend 105 s, dont l'essentiel pour l'union des zones (Z05, Z08). L'édition devra contrôler la zone modifiée et ses voisines seulement.
