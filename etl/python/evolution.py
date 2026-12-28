"""Bloc F : deux versions du PLUi (05/03/2026 et 15/09/2026), chargées depuis les archives CNIG du GPU.

Le WFS ne sert que la version en vigueur. Les archives gardent chaque version telle qu'elle a été déposée.
"""
from __future__ import annotations

from .commun import BRUT, connexion, enregistrer_source, journal, log, ogr_vers_pg, telecharger

PACK = "https://data.geopf.fr/telechargement/download/pack_plui"
VERSIONS = {
    "20260305": "054a59fddfb4d3fc9068f32717340390",
    "20260915": "1ec64ec9c97708447e9c68179b3ab20a",
}
COUCHES = {"ZONE_URBA": "z", "PRESCRIPTION_SURF": "s", "PRESCRIPTION_LIN": "l", "PRESCRIPTION_PCT": "p"}


def charger() -> None:
    with connexion() as cnx:
        enregistrer_source(
            cnx, source_id="gpu_plui_versions", theme="Urbanisme",
            nom="PLUi de Grenoble-Alpes Métropole, archives CNIG des versions du 05/03/2026 et du 15/09/2026",
            producteur="Grenoble-Alpes Métropole, diffusé par l'IGN (Géoportail de l'Urbanisme)",
            url=PACK + "/PACK_DU_200040715_<document>/200040715_PLUi_<date>.zip", licence="Licence Ouverte 2.0",
            format="ZIP, Shapefile EPSG:2154", version="20260305 et 20260915")
        cnx.commit()
        with journal(cnx, "gpu_plui_versions") as etat:
            with cnx.cursor() as cur:
                cur.execute("TRUNCATE planif.plui_version_objet")
            cnx.commit()
            for date, doc in VERSIONS.items():
                nom = f"200040715_PLUi_{date}"
                zip_ = telecharger(f"{PACK}/PACK_DU_200040715_{doc}/{nom}.zip", BRUT / "plui_versions" / f"{nom}.zip",
                                   max_age_jours=3650)
                for couche, geom_type in COUCHES.items():
                    shp = f"/vsizip/{zip_}/{nom}/Donnees_geographiques/200040715_{couche}_{date}.shp"
                    ogr_vers_pg(shp, "planif._stg_version", srs_source="EPSG:2154",
                                options=["-nlt", "PROMOTE_TO_MULTI", "-lco", "PRECISION=NO",
                                             # Le DBF coupe certains libellés à 254 octets au milieu d'un caractère :
                                             # hors COPY, GDAL remplace le caractère coupé au lieu d'échouer.
                                             "--config", "PG_USE_COPY", "NO"])
                    with cnx.cursor() as cur:
                        z = geom_type == "z"
                        cur.execute(f"""
                            INSERT INTO planif.plui_version_objet
                                (version, geom_type, libelle, libelong, typezone, typepsc, stypepsc, txt, urlfic, geom)
                            SELECT %s, %s, libelle, {'libelong' if z else 'NULL'}, {'typezone' if z else 'NULL'},
                                   {'NULL' if z else 'typepsc'}, {'NULL' if z else 'stypepsc'}, {'NULL' if z else 'txt'},
                                   urlfic, ST_MakeValid(geom)
                            FROM planif._stg_version""", (date, geom_type))
                        log.info("%s %s : %d objets", date, couche, cur.rowcount)
                        cur.execute("DROP TABLE planif._stg_version")
                    cnx.commit()
            with cnx.cursor() as cur:
                cur.execute("SELECT count(*) FROM planif.plui_version_objet")
                etat["lignes"] = cur.fetchone()[0]
