"""Bloc A : effet de chaque prescription du PLUi et lien vers sa page du règlement.

L'effet (interdit, limite, oblige, protège, informe) vient de ref/plui/effets_prescriptions.csv,
écrit à partir du libellé CNIG et du texte du règlement. La page est cherchée dans le PDF :
par l'identifiant de l'objet (emplacements réservés, OAP), par la catégorie (patrimoine),
sinon par la section lue dans le sommaire. Aucune règle n'est déduite d'une donnée absente.
"""
from __future__ import annotations

import csv
import re
import subprocess
import unicodedata
from pathlib import Path

from .commun import BRUT, connexion, enregistrer_source, journal, log, telecharger

BASE = "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/"
DOCS = {
    "T1_1": "3_1_Reglement_ecrit/T1_1_REGLES_COMMUNES_LEXIQUE.pdf",
    "T1_3": "3_1_Reglement_ecrit/T1_3_REGLEMENT_PATRIMOINE.pdf",
    "T6_1": "3_1_Reglement_ecrit/T6_1_LISTE_EMPLACEMENTS_RESERVES.pdf",
    "T6_2": "3_1_Reglement_ecrit/T6_2_LISTE_ER_MIXITE_SOCIALE.pdf",
    "OAP_1_26": "4_2_OAP_sectorielles/OAP_1_26_Bresson_Grenoble.pdf",
    "OAP_27_49": "4_2_OAP_sectorielles/OAP_27_49_LeGua_PontdeClaix.pdf",
    "OAP_50_70": "4_2_OAP_sectorielles/OAP_50_70_QuaixenChartreuse_StPierredeMesage.pdf",
    "OAP_71_94": "4_2_OAP_sectorielles/OAP_71_94_SappeyenChartreuse_Vizille.pdf",
}
REF = Path(__file__).resolve().parents[2] / "ref" / "plui"
DOSSIER = BRUT / "plui" / "reglement"

# Tome 1.3 : page du sommaire (numéro imprimé) de chaque catégorie, lettre en tête de l'identifiant.
# Le PDF compte deux pages de plus que la numérotation imprimée (couverture et page de garde).
CATEGORIES_PATRIMOINE = {
    "A": 9, "B": 9, "C": 9, "D": 9, "E": 23, "F": 27, "G": 31, "H": 37, "I": 39, "J": 42, "K": 43,
    "L": 43, "M": 46, "N": 46, "O": 50, "P": 50, "Q": 53, "R": 53, "S": 54, "T": 54, "U": 56,
}
DECALAGE_T1 = 2


def pages_texte(cle: str) -> list[str]:
    pdf = telecharger(BASE + DOCS[cle], DOSSIER / Path(DOCS[cle]).name, max_age_jours=90)
    txt = pdf.with_suffix(".txt")
    if not txt.exists() or txt.stat().st_mtime < pdf.stat().st_mtime:
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True, stderr=subprocess.DEVNULL)
    return txt.read_text(encoding="utf-8", errors="replace").split("\f")


def page_identifiant(pages: list[str], ident: str) -> int | None:
    """Première page où une ligne commence par l'identifiant (listes des emplacements réservés)."""
    motif = re.compile(rf"^\s*{re.escape(ident)}(\s|$)", re.M)
    for i, p in enumerate(pages, start=1):
        if motif.search(p):
            return i
    return None


def _cle_tri(nom: str) -> str:
    """Ordre alphabétique des fichiers d'OAP : sans accent ni article en tête (« Le Gua » se range à G)."""
    sans = unicodedata.normalize("NFD", nom).encode("ascii", "ignore").decode().lower()
    return re.sub(r"^(le|la|les) ", "", sans)


# Les quatre fichiers d'OAP sectorielles suivent l'ordre alphabétique des communes, bornes incluses.
BORNES_OAP = [("OAP_1_26", "Bresson", "Grenoble"), ("OAP_27_49", "Le Gua", "Le Pont-de-Claix"),
              ("OAP_50_70", "Quaix-en-Chartreuse", "Saint-Pierre-de-Mésage"),
              ("OAP_71_94", "Le Sappey-en-Chartreuse", "Vizille")]


def fichier_oap(commune: str) -> str | None:
    k = _cle_tri(commune)
    for cle, debut, fin in BORNES_OAP:
        if _cle_tri(debut) <= k <= _cle_tri(fin):
            return cle
    return None


def effets() -> dict[tuple[str, str], dict]:
    with (REF / "effets_prescriptions.csv").open(encoding="utf-8") as f:
        return {(l["typepsc"], l["stypepsc"]): l for l in csv.DictReader(f)}


def charger() -> None:
    table = effets()
    textes = {cle: pages_texte(cle) for cle in DOCS}
    with connexion() as cnx:
        enregistrer_source(
            cnx, source_id="gam_reglement", theme="Urbanisme", nom="PLUi, règlement écrit, listes et OAP (PDF)",
            producteur="Grenoble-Alpes Métropole", url=BASE + "3_1_Reglement_ecrit/", licence="Document public, sans licence indiquée",
            version="Tome 1.1 : modification n°3 du 26/09/2025 ; tome 6.1 : fichier du 12/10/2026",
            format="PDF", remarque="Pages cherchées par identifiant, catégorie ou sommaire ; voir planif.prescription_regle")
        cnx.commit()
        with journal(cnx, "gam_reglement") as etat, cnx.cursor() as cur:
            cur.execute("DELETE FROM ref.prescription_effet")
            for (t, st), l in table.items():
                cur.execute("INSERT INTO ref.prescription_effet VALUES (%s, %s, %s, %s, %s, %s, %s)",
                            (t, st, l["effet"], l["resume"], l["document"] or None,
                             int(l["page"]) if l["page"] else None, l["section"] or None))
            cur.execute("DELETE FROM ref.zone_logement")
            with (REF / "zones_logement.csv").open(encoding="utf-8") as f:
                for l in csv.DictReader(f):
                    cur.execute("INSERT INTO ref.zone_logement VALUES (%s, %s, %s, %s, %s, %s)",
                                (l["reglement"], l["regle"], l["secteur"] or None, l["exception"] or None,
                                 int(l["page"]), l["extrait"]))
            cur.execute("DELETE FROM planif.prescription_regle")
            n = 0
            for couche in ("surf", "lin", "pct"):
                # Commune de l'objet : attribut insee, sinon commune qui contient un point de l'objet.
                cur.execute(f"""SELECT p.gid, p.typepsc, p.stypepsc, coalesce(p.txt, ''), coalesce(c.nom, c2.nom), p.urlfic
                                FROM planif.prescription_{couche} p
                                LEFT JOIN ref.commune c ON c.insee = p.insee
                                LEFT JOIN LATERAL (SELECT nom FROM ref.commune k
                                                   WHERE ST_Intersects(k.geom, ST_PointOnSurface(p.geom)) LIMIT 1) c2 ON c.insee IS NULL""")
                for gid, t, st, ident, commune, urlfic in cur.fetchall():
                    eff = table.get((t, st))
                    doc = eff["document"] if eff else None
                    url = None
                    page, methode = (int(eff["page"]), "sommaire") if eff and eff["page"] else (None, "non trouvée")
                    if t == "05" and st != "07" and ident:
                        doc = "T6_2" if st == "05" else "T6_1"
                        p = page_identifiant(textes[doc], ident)
                        page, methode = (p, "identifiant") if p else (None, "non trouvée")
                    elif t == "28" and ident:
                        p = page_identifiant(textes["T6_1"], ident)
                        if p:
                            doc, page, methode = "T6_1", p, "identifiant"
                    elif t in ("01", "07") and ident[:1] in CATEGORIES_PATRIMOINE and ident[1:2] == "_":
                        doc, methode = "T1_3", "catégorie"
                        page = CATEGORIES_PATRIMOINE[ident[0]] + DECALAGE_T1
                        if t == "01":
                            page = 54  # régime des espaces boisés classés, commun aux catégories Q à T
                    elif t == "18" and st == "00":
                        # Les titres des OAP sont des images : le fichier de la commune est trouvé, pas la page.
                        doc = fichier_oap(commune) if commune else None
                        page, methode = None, ("document" if doc else "non trouvée")
                    elif t == "18" and urlfic:
                        doc, url, page, methode = "OAP_P", urlfic, None, "document"
                    url = url or (BASE + DOCS[doc] if doc in DOCS else None)
                    cur.execute("INSERT INTO planif.prescription_regle VALUES (%s, %s, %s, %s, %s, %s)",
                                (couche, gid, doc, url, page, methode))
                    n += 1
            cur.execute("""SELECT methode, count(*) FROM planif.prescription_regle GROUP BY 1 ORDER BY 1""")
            log.info("pages : %s", cur.fetchall())
            etat["lignes"] = n


if __name__ == "__main__":
    charger()
