"""Chargement du PLUi de Grenoble-Alpes Métropole depuis le WFS de la Géoplateforme.

Le chargement remplace les objets du même idurba : on peut le relancer sans doublon.
"""
from __future__ import annotations

import json

from .commun import BRUT, PARTITION_PLUI, connexion, enregistrer_source, journal, ogr_vers_pg, wfs_geojson

COUCHES_GEO = ["zone_urba", "prescription_surf", "prescription_lin", "prescription_pct",
               "info_surf", "info_lin", "info_pct"]
CQL = f"partition='{PARTITION_PLUI}'"


def _colonnes(cnx, table: str) -> list[str]:
    with cnx.cursor() as cur:
        cur.execute("""SELECT column_name FROM information_schema.columns
                       WHERE table_schema = 'planif' AND table_name = %s ORDER BY ordinal_position""", (table,))
        return [r[0] for r in cur.fetchall()]


def _charger_doc(cnx) -> str:
    """doc_urba et doc_urba_com n'ont pas de géométrie : lecture directe du JSON."""
    dossier = BRUT / "plui"
    doc = json.loads(wfs_geojson("wfs_du:doc_urba", dossier / "doc_urba.geojson", cql=CQL).read_text())
    com = json.loads(wfs_geojson("wfs_du:doc_urba_com", dossier / "doc_urba_com.geojson", cql=CQL).read_text())
    p = doc["features"][0]["properties"]
    cols = [c for c in _colonnes(cnx, "doc_urba") if c != "source_id"]
    valeurs = [p.get(c) for c in cols]
    with cnx.cursor() as cur:
        cur.execute(
            f"INSERT INTO planif.doc_urba ({', '.join(cols)}, source_id) VALUES ({', '.join(['%s'] * len(cols))}, 'gpu_plui') "
            f"ON CONFLICT (idurba) DO UPDATE SET " + ", ".join(f"{c} = EXCLUDED.{c}" for c in cols if c != "idurba"),
            valeurs)
        cur.execute("DELETE FROM planif.doc_urba_com WHERE idurba = %s", (p["idurba"],))
        for f in com["features"]:
            cur.execute("INSERT INTO planif.doc_urba_com (idurba, insee) VALUES (%s, %s)",
                        (f["properties"]["idurba"], f["properties"]["insee"]))
    return p["idurba"]


def charger() -> None:
    with connexion() as cnx:
        enregistrer_source(
            cnx, source_id="gpu_plui", theme="Urbanisme", nom="PLUi de Grenoble-Alpes Métropole",
            producteur="Grenoble-Alpes Métropole, diffusé par l'IGN (Géoportail de l'Urbanisme)",
            url="https://data.geopf.fr/wfs/ows (wfs_du, partition DU_200040715)", licence="Licence Ouverte 2.0",
            format="WFS 2.0, GeoJSON EPSG:2154")
        cnx.commit()
        with journal(cnx, "gpu_plui") as etat:
            idurba = _charger_doc(cnx)
            total = 0
            for couche in COUCHES_GEO:
                fichier = wfs_geojson(f"wfs_du:{couche}", BRUT / "plui" / f"{couche}.geojson", cql=CQL)
                n = len(json.loads(fichier.read_text())["features"])
                with cnx.cursor() as cur:
                    cur.execute("DELETE FROM planif.{} WHERE idurba = %s".format(couche), (idurba,))
                total += n
                if n == 0:
                    continue
                cnx.commit()
                ogr_vers_pg(fichier, f"planif._stg_{couche}", srs_source="EPSG:2154")
                cols = [c for c in _colonnes(cnx, couche)]
                stg = set(_colonnes(cnx, f"_stg_{couche}"))
                # Une chaîne vide reste une chaîne vide : le contrôle Z06 doit la distinguer d'un nul.
                select = ", ".join(c if c in stg else f"NULL AS {c}" for c in cols)
                with cnx.cursor() as cur:
                    cur.execute(f"INSERT INTO planif.{couche} ({', '.join(cols)}) SELECT {select} FROM planif._stg_{couche}")
                    cur.execute(f"DROP TABLE planif._stg_{couche}")
            with cnx.cursor() as cur:
                cur.execute("""UPDATE ref.source SET version = %s, date_version = to_date(d.datappro, 'YYYYMMDD'),
                               nb_objets = %s, remarque = 'gpu_timestamp ' || d.gpu_timestamp
                               FROM planif.doc_urba d WHERE d.idurba = %s AND ref.source.source_id = 'gpu_plui'""",
                            (idurba, total, idurba))
            etat["lignes"] = total


if __name__ == "__main__":
    charger()
