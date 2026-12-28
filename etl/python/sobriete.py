"""Espace 5 : consommation d'espaces NAF du Cerema, par commune, année et destination."""
from __future__ import annotations

import csv

from .commun import BRUT, connexion, enregistrer_source, journal, log, telecharger

URL = ("https://static.data.gouv.fr/resources/consommation-despaces-naturels-agricoles-et-forestiers-du-1er-janvier-2011-"
       "au-1er-janvier-2025/20260724-142909/conso-com.csv")
PAGE = "https://www.data.gouv.fr/datasets/consommation-despaces-naturels-agricoles-et-forestiers-du-1er-janvier-2011-au-1er-janvier-2025"
EPCI = "200040715"
# Suffixes du dictionnaire du Cerema (table_commune) : destination de l'espace consommé.
USAGES = {"hab": "habitat", "act": "activite", "mix": "mixte", "rou": "route", "fer": "fer", "inc": "inconnu"}
ANNEES = range(2011, 2025)
ENTIERS = ["pop11", "pop16", "pop22", "men11", "men16", "men22", "emp11", "emp16", "emp22"]


def _nombre(v: str) -> float:
    return float(v) if v not in ("", "NA") else 0.0


def charger() -> None:
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="cerema_conso", theme="Sobriété foncière",
                           nom="Consommation d'espaces naturels, agricoles et forestiers, 2011 à 2025 (conso_com.csv)",
                           producteur="Cerema, d'après les fichiers fonciers (DGFiP)", url=PAGE, licence="Licence Ouverte 2.0",
                           version="flux du 1er janvier 2011 au 1er janvier 2025, fichier du 24/07/2026", format="CSV",
                           taille_octets=32598117,
                           remarque="Surfaces en m² dans le fichier. Mesure fiscale, pas une photo-interprétation.")
        cnx.commit()
        f = telecharger(URL, BRUT / "cerema" / "conso_com_2011_2025.csv", max_age_jours=90)
        with journal(cnx, "cerema_conso") as etat, cnx.cursor() as cur:
            with f.open(encoding="utf-8", newline="") as fichier:
                lignes = [l for l in csv.DictReader(fichier) if l["epci25"] == EPCI]
            cur.execute("SELECT count(*) FROM ref.commune")
            attendu = cur.fetchone()[0]
            if len(lignes) != attendu:
                raise RuntimeError(f"{len(lignes)} communes dans le fichier du Cerema, {attendu} attendues")
            cur.execute("TRUNCATE foncier.conso_flux, foncier.conso_commune")
            flux = [(l["idcom"], a, usage, _nombre(l[f"art{a % 100:02d}{suffixe}{a % 100 + 1:02d}"]))
                    for l in lignes for a in ANNEES for suffixe, usage in USAGES.items()]
            cur.executemany("INSERT INTO foncier.conso_flux VALUES (%s, %s, %s, %s)", flux)
            cur.executemany(
                f"""INSERT INTO foncier.conso_commune VALUES ({', '.join(['%s'] * 17)})""",
                [(l["idcom"], l["idcomtxt"], _nombre(l["naf11art21"]), _nombre(l["naf21art25"]), _nombre(l["naf11art25"]),
                  _nombre(l["naf11art22"]), _nombre(l["surfcom2025"]), _nombre(l["artcom1125"]),
                  *[round(_nombre(l[c])) for c in ENTIERS]) for l in lignes])
            etat["lignes"] = len(flux)
        log.info("Cerema : %d communes, %d flux", len(lignes), len(flux))


MELODI = "https://api.insee.fr/melodi/data/DS_RP_SERIE_HISTORIQUE"
MESURES = {("POP", "_T"): "population", ("DWELLINGS", "_T"): "logements", ("DWELLINGS", "DW_MAIN"): "residences_principales",
           ("DWELLINGS", "DW_SEC_DW_OCC"): "residences_secondaires", ("DWELLINGS", "DW_VAC"): "logements_vacants"}


def recensement() -> None:
    """Population et logements des recensements, une requête par commune."""
    import json
    import time
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="insee_rp_serie", theme="Observatoire",
                           nom="Série historique du recensement de la population (DS_RP_SERIE_HISTORIQUE)",
                           producteur="INSEE", url=MELODI, licence="Licence Ouverte 2.0",
                           version="recensements 1968 à 2023", format="API JSON Melodi",
                           remarque="Population, logements, résidences principales, secondaires, logements vacants.")
        cnx.commit()
        with journal(cnx, "insee_rp_serie") as etat, cnx.cursor() as cur:
            cur.execute("SELECT insee FROM ref.commune ORDER BY insee")
            communes = [r[0] for r in cur.fetchall()]
            lignes = []
            for insee in communes:
                chemin = BRUT / "insee" / f"rp_serie_{insee}.json"
                en_cache = chemin.exists()
                f = telecharger(MELODI, chemin, max_age_jours=90,
                                params={"GEO": f"COM-{insee}", "maxResult": 1000})
                for o in json.loads(f.read_text(encoding="utf-8"))["observations"]:
                    d = o["dimensions"]
                    mesure = MESURES.get((d["RP_MEASURE"], d["OCS"]))
                    if mesure:
                        lignes.append((insee, int(d["TIME_PERIOD"]), mesure, o["measures"]["OBS_VALUE_NIVEAU"]["value"]))
                # Melodi limite le nombre d'appels par minute sans clé.
                if not en_cache:
                    time.sleep(2.5)
            if {l[0] for l in lignes} != set(communes):
                raise RuntimeError("commune absente de la série historique")
            cur.execute("TRUNCATE obs.rp_serie")
            cur.executemany("INSERT INTO obs.rp_serie VALUES (%s, %s, %s, %s)", lignes)
            etat["lignes"] = len(lignes)
