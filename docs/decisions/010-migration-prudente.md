# 010. Migration sans correction silencieuse

Date : 23/12/2026.

Contexte : passer un PLUi de la v2017 ou v2022 à la v2024 rev. 2025-06 demande des choix. Certains attributs n'ont pas d'équivalent direct (DESTDOMI et FORMDOMI). D'autres n'existent pas dans la source (NATURE, SYMBOLE, NOMRAPP).

Décision : la migration n'applique que les transformations sûres. Un cas ambigu garde sa valeur et reçoit une proposition au journal. Un attribut sans source reste vide. Le résultat est contrôlé avec les mêmes règles que la source.

Conséquences : le PLUi migré garde 3 730 anomalies sur 27 915. Elles disent ce que la collectivité doit arbitrer ou compléter. Inventer un SYMBOLE ou un NOMRAPP aurait donné un jeu conforme en apparence et faux.
