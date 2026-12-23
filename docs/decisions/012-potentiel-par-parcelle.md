# 012. Potentiel foncier par parcelle, seuils réglables

Date : 23/12/2026.

Contexte : le Cerema repère les gisements par unité foncière, à partir des fichiers fonciers. Ces fichiers ne sont ouverts qu'aux ayants droit. Les seuils de part bâtie, de pente et de largeur n'ont pas de valeur officielle.

Décision : le repérage se fait par parcelle cadastrale. Seul le seuil de 400 m² s'appuie sur une source (Cerema, JNDF 2025). Les autres sont des hypothèses UrbaScope, affichées comme telles et réglables. La base diffuse une enveloppe large de candidats (150 m², moins de 30 % bâti). Le filtre fin se fait dans la carte et dans l'API, avec la même règle testée sur les mêmes cas.

Conséquences : les curseurs répondent sans appel au serveur, y compris dans la démo. Le jardin d'une maison ou l'espace commun d'une copropriété peut sortir comme potentiel. Chaque parcelle porte la mention « à vérifier ».
