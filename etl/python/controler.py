"""Contrôle CNIG d'un jeu de données : règles SQL, puis vérification des liens.

Usage (dans le conteneur) :
    python3 -m etl.python.controler                 # PLUi chargé (schéma planif)
    python3 -m etl.python.controler jeu schema      # autre jeu, même structure
    python3 -m etl.python.controler --sans-liens    # sans requêtes HTTP
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

import requests
from psycopg import sql

from .commun import UA, connexion, journal, log
from .schema import appliquer

# Délai entre deux requêtes vers le même serveur : la vérification ne doit pas le charger.
PAUSE_S = 0.5
VALIDITE_JOURS = 7
JEU_TEST = Path(__file__).resolve().parents[2] / "tests" / "jeux" / "jeu_controle.sql"


def _statut(url: str) -> str:
    """Code HTTP d'une adresse. Certains serveurs refusent HEAD : on essaie alors GET."""
    try:
        r = requests.head(url, headers=UA, timeout=20, allow_redirects=True)
        if r.status_code in (403, 405, 501):
            r = requests.get(url, headers=UA, timeout=30, stream=True, allow_redirects=True)
            r.close()
        return str(r.status_code)
    except requests.RequestException as exc:
        return f"erreur {type(exc).__name__}"


def verifier_liens(cnx, jeu: str, schema: str) -> int:
    """Règle L01 : une requête par adresse distincte, résultats gardés 7 jours."""
    with cnx.cursor() as cur:
        cur.execute("""CREATE TABLE IF NOT EXISTS planif.lien_verifie (
                           url text PRIMARY KEY, statut text NOT NULL, verifie timestamptz NOT NULL DEFAULT now())""")
        cur.execute(sql.SQL("""
            SELECT DISTINCT url FROM (
                SELECT unnest(ARRAY[urlreg, urlplan, urlpe, urlrapp]) AS url FROM {s}.doc_urba
                UNION ALL SELECT urlfic FROM {s}.zone_urba
                UNION ALL SELECT urlfic FROM {s}.prescription_surf
                UNION ALL SELECT urlfic FROM {s}.prescription_lin
                UNION ALL SELECT urlfic FROM {s}.prescription_pct
                UNION ALL SELECT urlfic FROM {s}.info_surf
                UNION ALL SELECT urlfic FROM {s}.info_lin
                UNION ALL SELECT urlfic FROM {s}.info_pct) u
            WHERE url ~ '^https?://'
              AND url NOT IN (SELECT url FROM planif.lien_verifie WHERE verifie > now() - %s * interval '1 day')
            ORDER BY url""").format(s=sql.Identifier(schema)), (VALIDITE_JOURS,))
        a_verifier = [r[0] for r in cur.fetchall()]
    log.info("liens à vérifier : %d", len(a_verifier))
    for url in a_verifier:
        statut = _statut(url)
        with cnx.cursor() as cur:
            cur.execute("""INSERT INTO planif.lien_verifie (url, statut) VALUES (%s, %s)
                           ON CONFLICT (url) DO UPDATE SET statut = EXCLUDED.statut, verifie = now()""", (url, statut))
        cnx.commit()
        time.sleep(PAUSE_S)

    with cnx.cursor() as cur:
        cur.execute("DELETE FROM planif.anomalie WHERE jeu = %s AND regle = 'L01'", (jeu,))
        cur.execute(sql.SQL("""
            INSERT INTO planif.anomalie (jeu, idurba, regle, couche, gid, valeur, message, geom)
            SELECT %(jeu)s, o.idurba, 'L01', o.couche, o.gid, o.url,
                   'Lien inaccessible (' || l.statut || ')', o.geom
            FROM (
                SELECT idurba, 'DOC_URBA' AS couche, NULL::bigint AS gid, unnest(ARRAY[urlreg, urlplan, urlpe, urlrapp]) AS url,
                       NULL::geometry AS geom FROM {s}.doc_urba
                UNION ALL SELECT idurba, 'ZONE_URBA', gid, urlfic, geom FROM {s}.zone_urba
                UNION ALL SELECT idurba, 'PRESCRIPTION_SURF', gid, urlfic, geom FROM {s}.prescription_surf
                UNION ALL SELECT idurba, 'PRESCRIPTION_LIN', gid, urlfic, geom FROM {s}.prescription_lin
                UNION ALL SELECT idurba, 'PRESCRIPTION_PCT', gid, urlfic, geom FROM {s}.prescription_pct
                UNION ALL SELECT idurba, 'INFO_SURF', gid, urlfic, geom FROM {s}.info_surf
                UNION ALL SELECT idurba, 'INFO_LIN', gid, urlfic, geom FROM {s}.info_lin
                UNION ALL SELECT idurba, 'INFO_PCT', gid, urlfic, geom FROM {s}.info_pct) o
            JOIN planif.lien_verifie l ON l.url = o.url
            WHERE l.statut <> '200'""").format(s=sql.Identifier(schema)), {"jeu": jeu})
        n = cur.rowcount
        cur.execute("""UPDATE planif.anomalie a SET insee = c.insee FROM ref.commune c
                       WHERE a.jeu = %s AND a.regle = 'L01' AND a.geom IS NOT NULL
                         AND ST_Intersects(c.geom, ST_PointOnSurface(ST_MakeValid(a.geom)))""", (jeu,))
    cnx.commit()
    return n


def rafraichir(cur) -> None:
    """Vues diffusées : tuiles des anomalies et comparaison par zone."""
    cur.execute("REFRESH MATERIALIZED VIEW diffusion.anomalie")
    cur.execute("REFRESH MATERIALIZED VIEW diffusion.anomalie_repere")
    cur.execute("REFRESH MATERIALIZED VIEW diffusion.zone_controle")


def controler(jeu: str = "plui", schema: str = "planif", liens: bool = True) -> dict[str, int]:
    appliquer("1[0-9]_*.sql")
    with connexion() as cnx:
        with journal(cnx, f"controle_{jeu}") as etat:
            debut = time.monotonic()
            with cnx.cursor() as cur:
                cur.execute("SELECT regle, nb FROM planif.controler(%s, %s)", (jeu, schema))
                resultat = dict(cur.fetchall())
            log.info("règles SQL : %.0f s", time.monotonic() - debut)
            if liens:
                resultat["L01"] = verifier_liens(cnx, jeu, schema)
            with cnx.cursor() as cur:
                cur.execute("SELECT planif.bilan(%s, %s)", (jeu, schema))
                rafraichir(cur)
            etat["lignes"] = sum(resultat.values())
    for regle, nb in sorted(resultat.items()):
        log.info("%s : %d", regle, nb)
    return resultat


def migrer(source: str = "planif", cible: str = "migration_v2024") -> None:
    """Migre le PLUi vers la v2024 rev. 2025-06, puis contrôle le résultat (jeu « migration »)."""
    with connexion() as cnx, cnx.cursor() as cur:
        cur.execute("SELECT regle, traitement, nb FROM planif.migrer(%s, %s)", (source, cible))
        for regle, traitement, nb in cur.fetchall():
            log.info("migration %s (%s) : %d", regle, traitement, nb)
        cnx.commit()
    controler("migration", cible)


def jeu_test() -> None:
    """Construit et contrôle le jeu à une erreur par règle, montré dans l'interface."""
    with connexion() as cnx, cnx.cursor() as cur:
        cur.execute(JEU_TEST.read_text(encoding="utf-8"))
        cur.execute("SELECT planif.controler('test_erreurs', 'jeu_erreurs')")
        rafraichir(cur)
        cnx.commit()
    log.info("jeu de test contrôlé")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    controler(*args[:2], liens="--sans-liens" not in sys.argv)
    if not args:
        migrer()
        jeu_test()
