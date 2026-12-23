# 011. Secret DVF appliqué dans la base

Date : 23/12/2026.

Contexte : les conditions DVF interdisent la réidentification des personnes. UrbaScope ne diffuse que des médianes de groupes d'au moins 5 ventes. La comparaison de secteurs calcule une médiane sur un contour choisi par l'utilisateur.

Décision : les tables de ventes restent dans le schéma `foncier`, que le rôle de l'API ne lit pas. Les agrégats passent par `diffusion.dvf_prix` et par des fonctions SECURITY DEFINER qui appliquent le seuil de 5 ventes elles-mêmes. Pour un secteur, la médiane est arrondie à 10 €/m² et le secteur fait au moins 1 ha.

Conséquences : un défaut de l'API ou du client ne peut pas sortir une vente. Un test vérifie que le rôle lecteur reçoit une erreur de droits sur les tables de ventes. Le risque d'une déduction par différence entre deux secteurs voisins est réduit, pas supprimé : il est écrit dans la méthode.
