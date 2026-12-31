"""Hauteur et emprise au sol de chaque zone, lues dans le règlement écrit par zone de la Métropole.

Seul le règlement en vigueur est en ligne : les règlements des versions anciennes ne sont plus publiés.
Les valeurs retenues sont relues à la main et écrites dans ref/plui/hauteur_emprise.csv, avec la page.
Ce module télécharge les PDF et extrait les articles 4.4 (emprise) et 4.6 (hauteur) pour cette relecture.
Usage : python3 -m etl.python.memoire_reglement
"""
from __future__ import annotations

import json
import re
import subprocess

import requests

from .commun import BRUT, UA, log, telecharger

BASE = "https://sitdl.lametro.fr/urba_posplu/Webcarto/Reglement_zonage/"
DOSSIER = BRUT / "plui_memoire" / "reglement_zone"


def zones_publiees() -> list[str]:
    """Noms des PDF du dossier, lus dans l'index du serveur."""
    r = requests.get(BASE, headers=UA, timeout=60)
    r.raise_for_status()
    return sorted(set(re.findall(r'href="([A-Za-z0-9]+)\.pdf"', r.text)))


def pages(zone: str) -> list[str]:
    pdf = telecharger(BASE + zone + ".pdf", DOSSIER / f"{zone}.pdf", max_age_jours=90)
    txt = pdf.with_suffix(".txt")
    if not txt.exists() or txt.stat().st_mtime < pdf.stat().st_mtime:
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True, stderr=subprocess.DEVNULL)
    return txt.read_text(encoding="utf-8", errors="replace").split("\f")


# Titre d'article en début de ligne, hors sommaire (le sommaire aligne des points de conduite).
TITRE = re.compile(r"^\s*(\d)\.(\d+)\.?\s+(\S.*)$", re.M)


def article(texte: list[str], numero: str) -> list[dict]:
    """Lignes d'un article, avec leur page PDF (1 = première page du fichier)."""
    lignes, dedans = [], False
    for i, p in enumerate(texte, start=1):
        for ligne in p.splitlines():
            m = TITRE.match(ligne)
            if m and "....." not in ligne:
                dedans = f"{m.group(1)}.{m.group(2)}" == numero
            if dedans and ligne.strip():
                lignes.append({"page": i, "texte": ligne.strip()})
    return lignes


def extraire() -> dict:
    sortie = {}
    for zone in zones_publiees():
        t = pages(zone)
        pied = next((m.group(0) for m in re.finditer(r"PLUi approuvé.*", "\n".join(t[:3]))), None)
        sortie[zone] = {"pages": len(t), "pied": pied, "emprise": article(t, "4.4"), "hauteur": article(t, "4.6")}
        log.info("%s : %d pages, emprise %d lignes, hauteur %d lignes", zone, len(t),
                 len(sortie[zone]["emprise"]), len(sortie[zone]["hauteur"]))
    chemin = DOSSIER / "articles.json"
    chemin.write_text(json.dumps(sortie, ensure_ascii=False, indent=1), encoding="utf-8")
    return sortie


if __name__ == "__main__":
    extraire()
