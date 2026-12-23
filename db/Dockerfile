# PostGIS 3.5 sur PostgreSQL 17 (image arm64 native déjà utilisée sur ce poste).
# pgRouting vient du dépôt PGDG pour rester aligné sur la version de PostgreSQL.
FROM imresamu/postgis:17-3.5
RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-17-pgrouting \
 && rm -rf /var/lib/apt/lists/*
COPY init/ /docker-entrypoint-initdb.d/
