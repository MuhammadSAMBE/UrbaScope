"""Annoncé contre constaté : notices du projet de modification n°3 du PLUi.

Usage : python3 -m etl.python.memoire_annonce [telecharger|charger]
Les notices sont celles du projet soumis à enquête publique (fichiers du 01/08/2024), pas du dossier approuvé
le 26/09/2025 : le projet a pu changer après l'enquête. Environ 90 Mo de PDF ; le texte sert à la relecture.
Les points sont relus à la main dans ref/plui/modification3_*.csv, puis comparés aux zones changées (63_memoire.sql).
"""
from __future__ import annotations

import csv
import subprocess
import sys
from pathlib import Path

from .commun import BRUT, connexion, enregistrer_source, log, telecharger

BASE = "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM_Projet_Modification3/"
NOTICES = ["Notice_Vol_1_infos_procedure.pdf", "Notice_Vol_2_modifs_portee_metropolitaine.pdf",
           "Notice_Vol_3_1_modifs_portee_communale.pdf", "Notice_Vol_3_2_modifs_portee_communale.pdf"]
DOSSIER = BRUT / "plui_memoire" / "modification3"
REF = Path(__file__).resolve().parents[2] / "ref" / "plui"


def telecharger_notices() -> None:
    for nom in NOTICES:
        pdf = telecharger(BASE + nom, DOSSIER / nom, max_age_jours=3650)
        txt = pdf.with_suffix(".txt")
        if not txt.exists():
            subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True)
        pages = txt.read_text(encoding="utf-8", errors="replace").count("\f")
        log.info("%s : %.1f Mo, %d pages", nom, pdf.stat().st_size / 1e6, pages)


def _lire(nom: str) -> list[dict]:
    with (REF / nom).open(encoding="utf-8") as f:
        return list(csv.DictReader(f, delimiter=";"))


def charger() -> None:
    """Charge la relecture des notices. Ne lit pas les PDF : la relecture est déjà faite dans les CSV."""
    with connexion() as cnx, cnx.cursor() as cur:
        enregistrer_source(
            cnx, source_id="metro_notice_modification3", theme="Urbanisme",
            nom="Notice explicative du projet de modification n°3 du PLUi, volumes 2, 3.1 et 3.2",
            producteur="Grenoble-Alpes Métropole", url=BASE, licence="Document public, sans licence indiquée",
            format="PDF", version="projet soumis à enquête publique, fichiers du 01/08/2024")
        cur.execute("TRUNCATE planif.memoire_annonce, planif.memoire_annonce_commune, planif.memoire_annonce_lecture")
        for r in _lire("modification3_annonce.csv"):
            cur.execute("INSERT INTO planif.memoire_annonce VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
                        (r["insee"], r["point"], r["volume"], int(r["page"]), r["lib_avant"], r["lib_apres"],
                         [p for p in r["parcelles"].split(",") if p], r["titre"]))
        for r in _lire("modification3_communes.csv"):
            cur.execute("INSERT INTO planif.memoire_annonce_commune VALUES (%s, %s, %s, %s)",
                        (r["insee"], r["volume"], r["points_lus"], r["sans_zonage"]))
        for r in _lire("modification3_ecarts.csv"):
            cur.execute("INSERT INTO planif.memoire_annonce_lecture VALUES (%s, %s, %s, %s)",
                        (r["insee"], r["lib_avant"], r["lib_apres"], r["lecture"]))
        cnx.commit()
        # La comparaison aux zones changées se fait dans 63_memoire.sql, appliqué après les chargements.
        cur.execute("SELECT count(*), count(DISTINCT point) FROM planif.memoire_annonce")
        log.info("notice relue : %d couples de zones annoncés, %d points", *cur.fetchone())


if __name__ == "__main__":
    {"telecharger": telecharger_notices, "charger": charger}[sys.argv[1] if len(sys.argv) > 1 else "telecharger"]()
