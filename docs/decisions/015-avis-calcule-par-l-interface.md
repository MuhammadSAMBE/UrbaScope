# 015. Avis de la fiche parcelle calculé par l'interface

Date : 28/12/2026.

Contexte : la fiche parcelle donne un avis pour un projet simple : favorable, sous conditions, défavorable ou à vérifier. Elle existe en mode complet (API) et dans la démo statique, sans serveur. Deux calculs de l'avis, l'un en Python et l'autre en TypeScript, finiraient par diverger.

Décision : l'API rend les faits de la parcelle, sourcés et datés : zones, prescriptions, servitudes, actes, pages du règlement. Une seule fonction TypeScript, `evaluer` (`web/src/donnees/droit.ts`), en tire l'avis et ses raisons. Elle est testée par Vitest. La démo sert les mêmes faits en fichiers JSON.

Conséquences : un changement de règle se fait à un seul endroit. L'avis dépend du projet choisi sans nouvel appel au serveur. Les faits restent lisibles sans l'avis, par l'API ou dans le PDF. Une règle absente des données n'est jamais déduite : la fonction rend « à vérifier ».
