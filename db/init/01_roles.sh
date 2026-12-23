#!/bin/bash
# Rôle en lecture seule pour l'API publique et Martin.
# Le mot de passe vient de .env, jamais du dépôt.
set -e
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'urba_lecteur') THEN
    CREATE ROLE urba_lecteur LOGIN PASSWORD '${URBA_LECTEUR_PASSWORD}';
  END IF;
END \$\$;
SQL
