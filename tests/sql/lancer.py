"""Lance les tests SQL : chaque fichier tests/sql/test_*.sql échoue par une exception (ASSERT).

Chaque fichier tourne dans une transaction annulée à la fin : la base reste intacte.
Une ligne « -- requiert : chemin.sql » exécute d'abord ce fichier, dans la même transaction.
"""
from __future__ import annotations

import sys
from pathlib import Path

import psycopg

DOSSIER = Path(__file__).resolve().parent
RACINE = DOSSIER.parents[1]


def main() -> int:
    echecs = 0
    with psycopg.connect() as cnx:
        for chemin in sorted(DOSSIER.glob("test_*.sql")):
            try:
                texte = chemin.read_text(encoding="utf-8")
                with cnx.cursor() as cur:
                    for ligne in texte.splitlines():
                        if ligne.startswith("-- requiert :"):
                            cur.execute((RACINE / ligne.split(":", 1)[1].strip()).read_text(encoding="utf-8"))
                    cur.execute(texte)
                print(f"ok      {chemin.name}")
            except psycopg.Error as exc:
                echecs += 1
                print(f"ÉCHEC   {chemin.name} : {exc.diag.message_primary}")
            finally:
                cnx.rollback()
    return 1 if echecs else 0


if __name__ == "__main__":
    sys.exit(main())
