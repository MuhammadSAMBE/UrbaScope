"""Contrôle de la fiche parcelle : 15 parcelles variées comparées à l'API Carto GPU de l'IGN.

L'API Carto interroge le Géoportail de l'urbanisme en direct. La fiche, elle, lit la copie chargée en base.
Le contrôle dit si les deux donnent les mêmes zones, prescriptions et servitudes sur chaque parcelle.
Usage : python3 -m etl.python.comparer_gpu (résultat dans data/raw/controle/comparaison_gpu.json).
"""
from __future__ import annotations

import json
import time

import requests

from .commun import BRUT, UA, connexion, log

API = "https://apicarto.ign.fr/api/gpu"
# Retrait de 1 m vers l'intérieur : un objet qui ne fait que border la parcelle ne compte pas,
# comme dans la fiche (seuil de 1 m² et de 5 % pour les zones).
RETRAIT_M = 1.0
PARCELLES = {
    "382290000A0227": "parcelle sur deux zones",
    "385290000A0116": "zone A",
    "382290000A0001": "zone N",
    "38229000AD0061": "zone AU",
    "38185000AB0021": "emplacement réservé",
    "38200000BC0013": "zone de PPRT",
    "38185000HV0069": "taux de taxe par section",
    "38059000AB0030": "droit de préemption renforcé",
    "38185000ES0024": "règle changée entre deux versions",
    "38382000BD0315": "secteur d'information sur les sols",
    "38185000BE0070": "plusieurs servitudes, SPR et monument",
    "38229000AM0124": "préemption, commune pilote",
    "38185000HV0001": "PPRT et taxe majorée",
    "38421000BC0265": "zone changée de UZ1 en AUCRU10",
    "38185000HK0018": "ancienne fuite de ZAD corrigée",
}


def _gpu(couche: str, geom: dict) -> list[dict]:
    for essai in range(3):
        r = requests.get(f"{API}/{couche}", params={"geom": json.dumps(geom)}, headers=UA, timeout=120)
        if r.status_code == 200:
            return [f["properties"] for f in r.json()["features"]]
        time.sleep(5 * (essai + 1))
    r.raise_for_status()
    return []


def comparer() -> list[dict]:
    resultats = []
    with connexion() as cnx, cnx.cursor() as cur:
        for idu, cas in PARCELLES.items():
            cur.execute("""SELECT ST_AsGeoJSON(ST_Transform(ST_SimplifyPreserveTopology(
                                      coalesce(nullif(ST_Buffer(geom, -%s), 'POLYGON EMPTY'::geometry), ST_PointOnSurface(geom)), 0.5), 4326), 7)
                           FROM foncier.parcelle WHERE idu = %s""", (RETRAIT_M, idu))
            geom = json.loads(cur.fetchone()[0])
            cur.execute("""SELECT array_agg(DISTINCT libelle ORDER BY libelle) FROM diffusion.parcelle_zone
                           WHERE idu = %s AND surface_m2 >= 1""", (idu,))
            zones_us = cur.fetchone()[0] or []
            cur.execute("""SELECT array_agg(DISTINCT typepsc || '-' || stypepsc ORDER BY typepsc || '-' || stypepsc)
                           FROM diffusion.prescription_droit x, foncier.parcelle p
                           WHERE p.idu = %s AND ST_Intersects(x.geom, ST_Buffer(p.geom, -%s))""", (idu, RETRAIT_M))
            psc_us = cur.fetchone()[0] or []
            cur.execute("""SELECT array_agg(DISTINCT categorie ORDER BY categorie) FROM diffusion.parcelle_servitude_droit
                           WHERE idu = %s""", (idu,))
            sup_us = cur.fetchone()[0] or []
            zones_gpu = sorted({p["libelle"] for p in _gpu("zone-urba", geom)})
            psc_gpu = sorted({f"{p['typepsc']}-{p['stypepsc']}" for c in ("prescription-surf", "prescription-lin", "prescription-pct")
                              for p in _gpu(c, geom)})
            sup_gpu = sorted({p["suptype"].upper() for c in ("assiette-sup-s", "assiette-sup-l", "assiette-sup-p")
                              for p in _gpu(c, geom)})
            ligne = {"idu": idu, "cas": cas,
                     "zones": {"gpu": zones_gpu, "fiche": zones_us},
                     "prescriptions": {"gpu": psc_gpu, "fiche": psc_us},
                     "servitudes": {"gpu": sup_gpu, "fiche": sup_us}}
            for k in ("zones", "prescriptions", "servitudes"):
                g, u = set(ligne[k]["gpu"]), set(ligne[k]["fiche"])
                ligne[k]["seulement_gpu"], ligne[k]["seulement_fiche"] = sorted(g - u), sorted(u - g)
            log.info("%s (%s) : zones %s, prescriptions +%s -%s, servitudes +%s -%s", idu, cas,
                     "identiques" if zones_gpu == zones_us else f"GPU {zones_gpu} / fiche {zones_us}",
                     ligne["prescriptions"]["seulement_gpu"], ligne["prescriptions"]["seulement_fiche"],
                     ligne["servitudes"]["seulement_gpu"], ligne["servitudes"]["seulement_fiche"])
            resultats.append(ligne)
    sortie = BRUT / "controle" / "comparaison_gpu.json"
    sortie.parent.mkdir(parents=True, exist_ok=True)
    sortie.write_text(json.dumps(resultats, ensure_ascii=False, indent=1), encoding="utf-8")
    return resultats


if __name__ == "__main__":
    comparer()
