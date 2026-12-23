"""Pool de connexions en lecture seule. Toutes les requêtes passent des paramètres, jamais de concaténation."""
from __future__ import annotations

import os
from contextlib import contextmanager

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

_pool: ConnectionPool | None = None


def pool() -> ConnectionPool:
    global _pool
    if _pool is None:
        _pool = ConnectionPool(min_size=1, max_size=8, kwargs={"row_factory": dict_row}, open=True)
    return _pool


@contextmanager
def curseur():
    with pool().connection() as cnx, cnx.cursor() as cur:
        yield cur


def lignes(sql: str, params: dict | tuple | None = None) -> list[dict]:
    with curseur() as cur:
        cur.execute(sql, params)
        return cur.fetchall()


def ligne(sql: str, params: dict | tuple | None = None) -> dict | None:
    r = lignes(sql, params)
    return r[0] if r else None


def fermer() -> None:
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None
