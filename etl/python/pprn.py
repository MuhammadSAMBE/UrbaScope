"""Zonage réglementaire des PPRN de Grenoble et Meylan.

Le WFS open-datara de ce zonage répond « Unauthorized » (voir risques.py). La DDT de l'Isère
publie aussi chaque plan en téléchargement simple (Atom) sur Géo-IDE. data.gouv.fr référence ce
canal, sous Licence Ouverte 2.0. C'est lui qui est lu ici : aucun accès refusé n'est contourné.

Trois plans couvrent les deux communes : PPRI Isère amont (Grenoble, Meylan), PPRI Drac aval
(Grenoble), PPRN multirisque de Meylan. Contrôle contre les plans PDF : docs/methodes.md.
"""
from __future__ import annotations

import zipfile

from .commun import BRUT, connexion, enregistrer_source, journal, log, ogr_vers_pg, telecharger

ATOM = "https://atom.geo-ide.developpement-durable.gouv.fr/atomArchive/GetResource?id={}&dataType=datasetAggregate"
ANNEXES = "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/01_Servitudes_Utilite_publique/"
DOSSIER = BRUT / "risques" / "pprn"

# idsup : enveloppe PM1 du même plan dans les SUP du GPU. zonage : pièce opposable, d'après l'arrêté.
PLANS = {
    "38DDT20040028": {
        "libelle": "PPRI Isère amont", "idsup": "PM1-130010960-011",
        "atom": "fr-120066022-orphan-7a9e9f7f-e4bf-4671-b8c5-c125e5441215",
        "datagouv": "https://www.data.gouv.fr/datasets/modification-ndeg1-du-ppri-isere-amont-approuvee-le-25-02-2026",
        "zonage": "Zonage approuvé le 30/07/2007 au 1/10 000, non modifié par la modification n°1 du 25/02/2026",
        "reglement": ANNEXES + "1D_PPRI/1D_1_PPRI_Isere_amont/1D1_4_PPRI_Isere_Amont_Reglement.pdf",
    },
    "38DDT20190003": {
        "libelle": "PPRI Drac aval", "idsup": "PM1-130010960-225",
        "atom": "fr-120066022-orphan-116c1811-3b73-45ce-a491-b003be3a9664",
        "datagouv": "https://www.data.gouv.fr/datasets/modification-ndeg1-ppri-drac-aval-approuvee-le-09-01-2026",
        "zonage": "Zonage approuvé le 17/07/2023 au 1/5 000, non modifié par la modification n°1 du 09/01/2026",
        "reglement": ANNEXES + "1D_PPRI/1D_4_PPRI_Drac_Aval/1D4_3_PPRI_Drac_Aval_Reglement.pdf",
    },
    "38DDT20060002": {
        "libelle": "PPRN de Meylan", "idsup": "PM1-130010960-024",
        "atom": "fr-120066022-orphan-0e213c6f-8b98-47f3-ba35-84494dbc5aae",
        "datagouv": "https://www.data.gouv.fr/datasets/pprn-de-meylan-approuve-le-16-12-2008",
        "zonage": "Zonage approuvé le 16/12/2008 (arrêté n° 2008-11468) au 1/5 000 sur fond cadastral",
        "reglement": ANNEXES + "1E_PPRN/1E_8_PPRN_Meylan/1E8_5_PPRN_Meylan_Reglement.pdf",
    },
}


def _couche(archive, id_gaspar: str) -> str:
    """Chemin de la couche des zones réglementaires dans l'archive décompressée."""
    dossier = DOSSIER / id_gaspar
    with zipfile.ZipFile(archive) as z:
        # Les noms viennent d'une archive téléchargée : on refuse tout chemin qui sortirait du dossier.
        for n in z.namelist():
            if n.startswith("/") or ".." in n.split("/"):
                raise ValueError(f"chemin refusé dans l'archive : {n}")
        z.extractall(dossier)
    trouves = sorted(dossier.glob("*/N_ZONE_REG_PPRN_*_S_038.shp"))
    if len(trouves) != 1:
        raise RuntimeError(f"{id_gaspar} : {len(trouves)} couches de zonage trouvées")
    return str(trouves[0])


def charger() -> None:
    with connexion() as cnx:
        for id_gaspar, p in PLANS.items():
            enregistrer_source(
                cnx, source_id=f"ddt38_pprn_{id_gaspar}", theme="Risques",
                nom=f"{p['libelle']}, zonage réglementaire", producteur="DDT de l'Isère",
                url=ATOM.format(p["atom"]), licence="Licence Ouverte 2.0", version=p["zonage"],
                format="Shapefile (standard COVADIS PPR) dans une archive Atom",
                remarque=f"Fiche data.gouv.fr : {p['datagouv']}. Règlement : {p['reglement']}")
        with cnx.cursor() as cur:
            for id_gaspar, p in PLANS.items():
                cur.execute("""INSERT INTO planif.pprn_plan VALUES (%s, %s, %s, %s, %s)
                               ON CONFLICT (id_gaspar) DO UPDATE SET idsup = EXCLUDED.idsup, libelle = EXCLUDED.libelle,
                                 zonage = EXCLUDED.zonage, reglement = EXCLUDED.reglement""",
                            (id_gaspar, p["idsup"], p["libelle"], p["zonage"], p["reglement"]))
        cnx.commit()
        for id_gaspar, p in PLANS.items():
            archive = telecharger(ATOM.format(p["atom"]), DOSSIER / f"{id_gaspar}.zip", max_age_jours=30)
            couche = _couche(archive, id_gaspar)
            with journal(cnx, f"ddt38_pprn_{id_gaspar}") as etat, cnx.cursor() as cur:
                ogr_vers_pg(couche, "planif._stg_pprn", options=["-nlt", "PROMOTE_TO_MULTI"])
                cur.execute("DELETE FROM planif.pprn_zone WHERE id_gaspar = %s", (id_gaspar,))
                # ST_MakeValid peut rendre des lignes sur les bords repliés : seules les surfaces comptent.
                cur.execute("""INSERT INTO planif.pprn_zone (id_gaspar, idsup, codezone, typereg, nom, geom)
                               SELECT %s, %s, codezone, typereg, nom, ST_Multi(g)
                               FROM (SELECT codezone, typereg, nom, ST_CollectionExtract(ST_MakeValid(geom), 3) AS g
                                     FROM planif._stg_pprn) s
                               WHERE NOT ST_IsEmpty(g)""", (id_gaspar, p["idsup"]))
                etat["lignes"] = cur.rowcount
                cur.execute("DROP TABLE planif._stg_pprn")
                log.info("%s : %d zones", p["libelle"], etat["lignes"])
