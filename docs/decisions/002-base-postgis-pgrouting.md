# 002. PostGIS 3.5 et pgRouting depuis PGDG

Date : 23/12/2026.

Décision : l'image `imresamu/postgis:17-3.5`, déjà présente sur le poste en arm64, plus le paquet `postgresql-17-pgrouting` du dépôt PGDG.

Raisons : l'image officielle `postgis/postgis` n'est publiée qu'en amd64. Réutiliser une image présente évite un téléchargement. Le paquet PGDG suit la version de PostgreSQL.

Versions obtenues : PostgreSQL 17.6, PostGIS 3.5.3, pgRouting 4.0.3. La version 4.1.0 de pgRouting, sortie le 23/12/2026, n'est pas encore dans PGDG.
