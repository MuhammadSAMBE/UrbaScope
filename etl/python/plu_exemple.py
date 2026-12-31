"""Deuxième PLU pour tester le script QGIS de comparaison : Voiron (38563), hors de la Métropole.

Usage : python3 -m etl.python.plu_exemple
Les archives du GPU font de 340 à 400 Mo, surtout en PDF. GDAL lit ZONE_URBA dans l'archive distante
par requêtes partielles (/vsizip//vsicurl/) : environ 0,5 Mo par version au lieu de l'archive entière.
"""
from __future__ import annotations

import subprocess

import requests

from .commun import BRUT, UA, connexion, enregistrer_source, log

INSEE = "38563"
API_GPU = "https://www.geoportail-urbanisme.gouv.fr/api/document"
DOSSIER = BRUT / f"plu_{INSEE}"


def main() -> None:
    r = requests.get(API_GPU, params={"partition": f"DU_{INSEE}"}, headers=UA, timeout=60)
    r.raise_for_status()
    versions = sorted((d for d in r.json() if d["type"] == "PLU"), key=lambda d: d["originalName"])
    DOSSIER.mkdir(parents=True, exist_ok=True)
    for d in versions:
        nom, date = d["originalName"], d["originalName"][-8:]
        sortie = DOSSIER / f"zone_urba_{date}.gpkg"
        if sortie.exists():
            continue
        source = (f"/vsizip//vsicurl/{API_GPU}/{d['id']}/download/DU_{INSEE}.zip"
                  f"/{nom}/Donnees_geographiques/{INSEE}_ZONE_URBA_{date}.shp")
        subprocess.run(["ogr2ogr", "-f", "GPKG", str(sortie), source, "-nln", "zone_urba"], check=True)
        log.info("%s : %s", nom, sortie.name)
    with connexion() as cnx:
        enregistrer_source(
            cnx, source_id="gpu_plu_voiron", theme="Urbanisme",
            nom=f"PLU de Voiron, ZONE_URBA des {len(versions)} versions déposées (test du script QGIS)",
            producteur="Commune de Voiron, diffusé par l'IGN (Géoportail de l'Urbanisme)",
            url=f"{API_GPU}?partition=DU_{INSEE}", licence="Licence Ouverte 2.0", format="Shapefile CNIG lu dans le ZIP",
            version=f"{versions[0]['originalName'][-8:]} à {versions[-1]['originalName'][-8:]}")
        cnx.commit()


if __name__ == "__main__":
    main()
