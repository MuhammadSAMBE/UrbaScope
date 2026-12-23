# UrbaScope, consignes de travail

Plateforme d'urbanisme sur Grenoble-Alpes Métropole (49 communes). Pilote : Grenoble (38185), Meylan (38229), Vaulnaveys-le-Haut (38529).
Lire `docs/ETAT.md` au début de chaque session. Le cahier des charges complet est dans `PROMPT_CLAUDE_CODE.md` (hors Git).

## Règles

- Logiciels gratuits et données ouvertes seulement. Chaque source est notée dans `docs/sources.md` et `ref.source`.
- Ne jamais inventer une donnée, un chiffre, un lien ou un code CNIG.
- Seuls les dossiers d'instruction sont fictifs, et l'interface le dit.
- Prix DVF agrégés, au moins 5 ventes par groupe. Pas d'indexation par les moteurs de recherche.
- Aucune donnée personnelle, aucun secret dans Git. Les données brutes restent hors Git.
- Mention « Document d'information sans valeur juridique. Seul le document approuvé par la collectivité fait foi. » sur les fiches.
- Une tâche n'est finie qu'après exécution et test.
- Python uniquement dans Docker. Garder 10 Go libres. Demander avant tout téléchargement de plus de 2 Go.
- Ne pas toucher aux projets Docker `hydrosig` et `observatoire-rh` (ports 3000, 5001, 5050, 5433, 5434, 8090).
- Demander avant de pousser, publier ou supprimer des données.

## Style

Français simple, phrases de moins de 20 mots, une idée par phrase. Vocabulaire du métier.
Pas de tiret cadratin ni demi-cadratin, pas d'emoji, pas de formule creuse ni d'adjectif vendeur.
Commentaires : le pourquoi, pas le quoi. Commits courts à l'impératif, sans signature d'outil.
Contrôle : `make style`.

## Commandes

```sh
make demarrer      # base, API, tuiles
make charger       # téléchargement et chargement des données (relançable)
make controler     # contrôles CNIG
make tests         # pytest, tests SQL, Vitest
make style         # contrôle d'écriture
make web           # interface en développement sur http://localhost:5180
make demo          # construction de la démo statique
```

## Conventions

- Stockage et calculs en EPSG:2154, tuiles en EPSG:3857, GeoJSON en EPSG:4326.
- Schémas : `ref`, `planif`, `foncier`, `ads`, `obs`, `edition`, `diffusion`. L'API publique ne lit que `diffusion`.
- Ports locaux : base 55432, API 8710, Martin 8711, interface 5180.
- Une branche par espace (`espace-01-explorateur`, ...). Décisions techniques dans `docs/decisions/`.
