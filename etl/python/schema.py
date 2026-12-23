"""Crée ou met à jour le schéma : exécute sql/*.sql dans l'ordre des numéros."""
from __future__ import annotations

from pathlib import Path

from .commun import connexion, executer_sql, log

SQL = Path(__file__).resolve().parents[2] / "sql"


def appliquer(motif: str = "0[0-9]_*.sql") -> None:
    with connexion() as cnx:
        for chemin in sorted(SQL.glob(motif)):
            log.info("SQL %s", chemin.name)
            executer_sql(cnx, chemin)
        cnx.commit()


if __name__ == "__main__":
    appliquer()
