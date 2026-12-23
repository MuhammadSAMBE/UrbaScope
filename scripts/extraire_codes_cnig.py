"""Extrait les listes de codes CNIG des PDF officiels et les écrit dans ref/cnig/.

Pourquoi : les registres CSV du CNIG suivent le projet v2026-08, pas la version
en vigueur. Le PDF de chaque version fait foi. On garde du PDF la liste des
couples (code, sous-code) et les géométries autorisées. Le libellé complet vient
du registre quand le couple y figure, car le texte du PDF coupe les libellés.

Usage (dans le conteneur) : python3 scripts/extraire_codes_cnig.py
"""
from __future__ import annotations

import csv
import re
import subprocess
from pathlib import Path

import requests

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "ref" / "cnig"
CACHE = Path("/data/raw/cnig")

PDF = {
    "2024-2025-06": "https://cnig.gouv.fr/IMG/pdf/252212_standard_cnig_plu_v2024_rev2025-06.pdf",
    "2017d": (
        "https://raw.githubusercontent.com/cnigfr/schema-plan-local-urbanisme/main/standard/"
        "standard%20PLU-CC%20versions%20ant%C3%A9rieures/standard%20PLU-CC%20v2017d%20rev.%20f%C3%A9vrier%202021/"
        "210217_Standard_CNIG_PLU_v2017d_Types_%C3%A9num%C3%A9r%C3%A9s.pdf"
    ),
}
REGISTRES = {
    "prescription": SORTIE / "260827_PrescriptionUrbaType.csv",
    "information": SORTIE / "260904_InformationUrbaType.csv",
}
LIGNE_CODE = re.compile(r"^\s{0,12}(\d{2})\s+(\d{2})\s+(.+?)\s*$")
GEOM = re.compile(r"((?:\b[SLP]\b\s*){1,3})$")


def texte_pdf(version: str) -> list[str]:
    """Renvoie le texte page par page."""
    CACHE.mkdir(parents=True, exist_ok=True)
    pdf = CACHE / f"standard_{version}.pdf"
    if not pdf.exists():
        r = requests.get(PDF[version], timeout=120)
        r.raise_for_status()
        pdf.write_bytes(r.content)
    txt = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], check=True, capture_output=True, text=True).stdout
    return txt.split("\f")


def bornes(version: str, nom: str) -> re.Pattern[str]:
    if version == "2017d":
        return re.compile(rf"Type énuméré : <{nom}>")
    return re.compile(rf"^{nom}\s+Millésime", re.M)


def extraire(version: str, nom: str, suivant: str | None) -> list[dict]:
    pages = texte_pdf(version)
    debut, fin = bornes(version, nom), bornes(version, suivant) if suivant else None
    actif, codes = False, []
    for num_page, page in enumerate(pages, 1):
        for ligne in page.splitlines():
            if debut.search(ligne):
                actif = True
                continue
            if actif and fin and fin.search(ligne):
                return codes
            if not actif:
                continue
            m = LIGNE_CODE.match(ligne)
            if not m:
                continue
            reste = m.group(3)
            g = GEOM.search(reste)
            geoms = "".join(sorted(set(g.group(1).split()), key="SLP".index)) if g else ""
            libelle = re.split(r"\s{2,}", reste)[0].strip()
            codes.append({"code": m.group(1), "sous_code": m.group(2), "libelle_pdf": libelle,
                          "geometries": geoms, "page": num_page})
    return codes


def registre(nom: str) -> dict[tuple[str, str], str]:
    sortie = {}
    with REGISTRES[nom].open(encoding="utf-8") as f:
        lecteur = csv.reader(f)
        next(lecteur)
        for ligne in lecteur:
            if len(ligne) >= 3 and ligne[0].strip().isdigit():
                sortie[(ligne[0].strip().zfill(2), ligne[1].strip().zfill(2))] = ligne[2].strip()
    return sortie


ENUMERATIONS = [
    # (liste en base, section du PDF, section suivante, registre, codes numériques sur 2 ou 4 chiffres)
    ("typedoc", "DocumentUrbaType", "EtatDocumentType", "260827_DocumentUrbaType.csv", 0),
    ("etat", "EtatDocumentType", "ReferentielSaisieType", "260827_EtatDocumentType.csv", 2),
    ("typeref", "ReferentielSaisieType", "ZoneUrbaType", "260827_ReferentielSaisieType.csv", 2),
    ("nomproc", "ProcedureUrbaType", "FormdomiType", "260827_ProcedureUrbaType.csv", 0),
    ("formdomi", "FormdomiType", "DestinationType", "260827_FormDomiType.csv", 4),
]


def enumerations() -> None:
    """Listes simples du PDF 2024 rev. 2025-06 (pages 25 à 28).

    Un code du registre n'est gardé que s'il figure en début de ligne dans la section du PDF.
    Le registre 2026-08 ajoute des codes (FORMDOMI 0504, 0505) absents de la version en vigueur.
    """
    pages = texte_pdf("2024-2025-06")
    # Les noms de types apparaissent aussi dans les tables d'attributs (pages 20 à 23).
    lignes_pdf = [(n, l) for n, p in enumerate(pages, 1) if n >= 25 for l in p.splitlines()]
    lignes = []
    for liste, section, suivant, fichier, largeur in ENUMERATIONS:
        entete = re.compile(rf"^\s*{section}\s*$")
        fin = re.compile(rf"^\s*{suivant}\s*$")
        actif, vus = False, {}
        for num_page, ligne in lignes_pdf:
            if entete.match(ligne):
                actif = True
            elif actif and fin.match(ligne):
                break
            elif actif:
                m = re.match(r"^\s{0,6}([A-Za-z0-9]{1,5})(?:\s|$)", ligne)
                if m:
                    vus.setdefault(m.group(1), (num_page, ligne))
        with (SORTIE / fichier).open(encoding="utf-8") as f:
            lecteur = csv.reader(f)
            next(lecteur)
            for ligne in lecteur:
                code = ligne[0].strip().zfill(largeur) if largeur else ligne[0].strip()
                if code not in vus:
                    print(f"{liste}: code {code} du registre absent du PDF 2025-06")
                    continue
                num_page, texte = vus[code]
                # ProcedureUrbaType : la colonne n° dit si le code doit être suivi d'un numéro.
                numero = "oui" if liste == "nomproc" and re.match(rf"^\s*{code}\s+x\b", texte) else ""
                libelle = ligne[1] if liste in ("etat", "typeref", "formdomi") else ligne[-1]
                lignes.append({"liste": liste, "code": code, "libelle": libelle.strip(), "page": num_page,
                               "numero": numero})
    chemin = SORTIE / "codes_enumerations_2024-2025-06.csv"
    with chemin.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["liste", "code", "libelle", "page", "numero"])
        w.writeheader()
        w.writerows(lignes)
    print(f"énumérations : {len(lignes)} codes")


def main() -> None:
    enumerations()
    plan = [("prescription", "PrescriptionUrbaType", "InformationUrbaType"),
            ("information", "InformationUrbaType", None)]
    for version in PDF:
        for nom, section, suivant in plan:
            codes = extraire(version, section, suivant)
            reg = registre(nom)
            # Doublons possibles quand une ligne est répétée en haut de page.
            vus, lignes = set(), []
            for c in codes:
                cle = (c["code"], c["sous_code"])
                if cle in vus:
                    continue
                vus.add(cle)
                c["libelle"] = reg.get(cle, c["libelle_pdf"])
                c["dans_registre_2026_08"] = "oui" if cle in reg else "non"
                lignes.append(c)
            chemin = SORTIE / f"codes_{nom}_{version}.csv"
            with chemin.open("w", encoding="utf-8", newline="") as f:
                w = csv.DictWriter(f, fieldnames=["code", "sous_code", "libelle", "geometries", "page",
                                                  "dans_registre_2026_08", "libelle_pdf"])
                w.writeheader()
                w.writerows(lignes)
            absents = sorted(set(reg) - vus)
            print(f"{version} {nom}: {len(lignes)} codes, {len(absents)} codes du registre absents du PDF {absents[:12]}")


if __name__ == "__main__":
    main()
