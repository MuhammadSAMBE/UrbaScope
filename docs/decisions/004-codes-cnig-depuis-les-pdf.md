# 004. Listes de codes CNIG tirées des PDF officiels

Date : 23/12/2026.

Contexte : les registres CSV du CNIG suivent le projet v2026-08. La cible du contrôle est la v2024 rev. 2025-06.

Décision : `scripts/extraire_codes_cnig.py` lit les couples (code, sous-code) et les géométries autorisées dans le PDF de chaque version. Le libellé complet vient du registre quand le couple y figure, car le texte du PDF coupe les libellés en fin de ligne.

Résultat : 169 codes de prescription en 2025-06, 156 en 2017d. Aucun code supprimé entre les deux versions, 13 ajoutés. Les 11 libellés qui diffèrent entre PDF et registre sont des artefacts d'extraction, sans écart de sens. Le registre contient 5 codes absents du PDF 2025-06 (18-17, informations 44-01, 44-02, 45-00, 70-00) : ils viennent du projet 2026-08 et ne sont pas chargés.
