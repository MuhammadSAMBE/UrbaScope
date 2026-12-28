"""Outils partagés du chargement : connexion, journal, téléchargement, WFS."""
from __future__ import annotations

import datetime as dt
import json
import logging
import os
import subprocess
import time
from contextlib import contextmanager
from pathlib import Path

import psycopg
import requests

DONNEES = Path(os.environ.get("URBA_DONNEES", "/data"))
BRUT = DONNEES / "raw"
WFS_GPF = "https://data.geopf.fr/wfs/ows"
UA = {"User-Agent": "UrbaScope/0.1 (projet open data)"}

PILOTE = {"38185": "Grenoble", "38229": "Meylan", "38529": "Vaulnaveys-le-Haut"}
SIREN_METRO = "200040715"
PARTITION_PLUI = f"DU_{SIREN_METRO}"

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", datefmt="%H:%M:%S")
log = logging.getLogger("urbascope")


def connexion() -> psycopg.Connection:
    return psycopg.connect(autocommit=False)


def dsn_ogr() -> str:
    e = os.environ
    # Le mot de passe reste dans PGPASSWORD : il ne doit pas apparaître dans les journaux.
    return f"PG:host={e['PGHOST']} port={e.get('PGPORT', '5432')} dbname={e['PGDATABASE']} user={e['PGUSER']}"


@contextmanager
def journal(cnx: psycopg.Connection, source_id: str):
    """Trace un chargement. En cas d'erreur, la transaction est annulée et l'échec noté."""
    with cnx.cursor() as cur:
        # Un processus tué ne passe pas par except : sa ligne resterait « en cours » sans fin.
        cur.execute("""UPDATE ref.journal SET fin = now(), statut = 'échec',
                       message = 'interrompu : un nouveau chargement de la même source a démarré'
                       WHERE source_id = %s AND statut = 'en cours'""", (source_id,))
        cur.execute("INSERT INTO ref.journal (source_id) VALUES (%s) RETURNING id", (source_id,))
        jid = cur.fetchone()[0]
    cnx.commit()
    etat = {"lignes": None}
    try:
        yield etat
        cnx.commit()
        with cnx.cursor() as cur:
            cur.execute("UPDATE ref.journal SET fin = now(), statut = 'succès', lignes = %s WHERE id = %s",
                        (etat["lignes"], jid))
        cnx.commit()
        log.info("%s : %s lignes", source_id, etat["lignes"])
    except Exception as exc:
        cnx.rollback()
        with cnx.cursor() as cur:
            cur.execute("UPDATE ref.journal SET fin = now(), statut = 'échec', message = %s WHERE id = %s",
                        (str(exc)[:2000], jid))
        cnx.commit()
        raise


def enregistrer_source(cnx: psycopg.Connection, **champs) -> None:
    """Insère ou met à jour la fiche d'une source (clé source_id)."""
    champs.setdefault("date_telechargement", dt.datetime.now(dt.timezone.utc))
    cols = list(champs)
    maj = ", ".join(f"{c} = EXCLUDED.{c}" for c in cols if c != "source_id")
    sql = (f"INSERT INTO ref.source ({', '.join(cols)}) VALUES ({', '.join(['%s'] * len(cols))}) "
           f"ON CONFLICT (source_id) DO UPDATE SET {maj}")
    with cnx.cursor() as cur:
        cur.execute(sql, [champs[c] for c in cols])


def telecharger(url: str, chemin: Path, max_age_jours: float = 7, params: dict | None = None) -> Path:
    """Télécharge avec cache local. Annonce la taille avant le transfert."""
    chemin.parent.mkdir(parents=True, exist_ok=True)
    if chemin.exists() and time.time() - chemin.stat().st_mtime < max_age_jours * 86400:
        return chemin
    tmp = chemin.with_suffix(chemin.suffix + ".part")
    # Trois essais : la Géoplateforme coupe parfois un long transfert en cours de route.
    for essai in range(1, 4):
        try:
            with requests.get(url, params=params, headers=UA, stream=True, timeout=300) as r:
                r.raise_for_status()
                taille = r.headers.get("Content-Length")
                log.info("Téléchargement %s (%s)", url, f"{int(taille) / 1e6:.1f} Mo" if taille else "taille inconnue")
                with tmp.open("wb") as f:
                    for bloc in r.iter_content(1 << 20):
                        f.write(bloc)
                if taille and not r.headers.get("Content-Encoding") and tmp.stat().st_size != int(taille):
                    raise requests.ConnectionError(f"transfert incomplet : {tmp.stat().st_size} octets sur {taille}")
            tmp.rename(chemin)
            return chemin
        except (requests.ConnectionError, requests.exceptions.ChunkedEncodingError, requests.Timeout) as e:
            tmp.unlink(missing_ok=True)
            if essai == 3:
                raise
            log.warning("Essai %d échoué (%s), nouvel essai dans %d s", essai, e, 10 * essai)
            time.sleep(10 * essai)
    return chemin


def wfs_geojson(couche: str, chemin: Path, cql: str | None = None, bbox: str | None = None,
                srs: str = "EPSG:2154", page: int = 5000, url: str = WFS_GPF, max_age_jours: float = 7,
                tri: str | None = "gid", proprietes: list[str] | None = None) -> Path:
    """Récupère une couche WFS complète, par pages triées, dans un seul GeoJSON.

    Le tri par gid garantit des pages stables : sans tri, GeoServer peut renvoyer
    deux fois le même objet d'une page à l'autre.
    """
    chemin.parent.mkdir(parents=True, exist_ok=True)
    if chemin.exists() and time.time() - chemin.stat().st_mtime < max_age_jours * 86400:
        return chemin
    params = {"SERVICE": "WFS", "VERSION": "2.0.0", "REQUEST": "GetFeature", "TYPENAMES": couche,
              "OUTPUTFORMAT": "application/json", "SRSNAME": srs, "COUNT": page}
    if cql:
        params["CQL_FILTER"] = cql
    if bbox:
        params["BBOX"] = bbox
    if tri:
        params["SORTBY"] = tri
    if proprietes:
        params["PROPERTYNAME"] = ",".join(proprietes)
    objets, debut = [], 0
    while True:
        params["STARTINDEX"] = debut
        for essai in range(4):
            try:
                r = requests.get(url, params=params, headers=UA, timeout=300)
                r.raise_for_status()
                lot = r.json().get("features", [])
                break
            except (requests.RequestException, ValueError):
                if essai == 3:
                    raise
                time.sleep(5 * (essai + 1))
        objets.extend(lot)
        log.info("%s : %d objets", couche, len(objets))
        if len(lot) < page:
            break
        debut += page
    crs = {"type": "name", "properties": {"name": f"urn:ogc:def:crs:{srs.replace(':', '::')}"}}
    chemin.write_text(json.dumps({"type": "FeatureCollection", "crs": crs, "features": objets}), encoding="utf-8")
    return chemin


def ogr_vers_pg(fichier: Path | str, table: str, srs_source: str | None = None, options: list[str] | None = None) -> None:
    """Charge un fichier dans une table de travail (remplacée à chaque fois)."""
    cmd = ["ogr2ogr", "-f", "PostgreSQL", dsn_ogr(), str(fichier), "-nln", table, "-overwrite",
           "-lco", "GEOMETRY_NAME=geom", "-lco", "FID=ogc_fid", "-lco", "SPATIAL_INDEX=NONE",
           "-t_srs", "EPSG:2154", "--config", "PG_USE_COPY", "YES"]
    if srs_source:
        cmd += ["-s_srs", srs_source]
    cmd += options or []
    subprocess.run(cmd, check=True)


def executer_sql(cnx: psycopg.Connection, chemin: Path) -> None:
    with cnx.cursor() as cur:
        cur.execute(chemin.read_text(encoding="utf-8"))
