"""Bloc B : servitudes d'utilité publique, avec générateur, acte et gestionnaire.

Les assiettes sont chargées par referentiels.servitudes. Ce module ajoute :
- les générateurs, servitudes, actes et gestionnaires du Géoportail de l'Urbanisme,
  pour les partitions qui ont au moins une assiette sur la Métropole ;
- les 28 catégories de la liste récapitulative du PLUi (annexe 1A1), avec les références,
  les services et les communes cités dans chaque fiche.
Une catégorie citée pour une commune mais absente des données publiées reste « à vérifier ».
"""
from __future__ import annotations

import csv
import json
import re
import subprocess
import unicodedata
from pathlib import Path

from .commun import BRUT, connexion, enregistrer_source, journal, log, ogr_vers_pg, telecharger, wfs_geojson

LISTE = ("https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/01_Servitudes_Utilite_publique/"
         "1A_Liste_SUP/1A1_Liste_Recap_SUP.pdf")
ANNEXES_GPU = "https://data.geopf.fr/annexes/gpu/documents"
REF = Path(__file__).resolve().parents[2] / "ref" / "sup"
DOSSIER = BRUT / "sup"
# Le PDF compte deux pages de plus que la numérotation imprimée (couverture et page blanche).
DECALAGE = 2
# Lignes de service à ne pas garder : adresses, téléphones, courriels.
COORDONNEES = re.compile(r"@|t[ée]l|cedex|\b\d{5}\b|\b\d{2}[ .]\d{2}[ .]\d{2}\b|\bBP\b|\bTSA\b", re.I)


def _normaliser(texte: str) -> str:
    t = unicodedata.normalize("NFD", texte).encode("ascii", "ignore").decode().lower()
    t = re.sub(r"\bsaint\b", "st", re.sub(r"[^a-z0-9]+", " ", t))
    return f" {re.sub(r'\s+', ' ', t).strip()} "


def _pages_liste() -> list[str]:
    pdf = telecharger(LISTE, DOSSIER / "1A1_Liste_Recap_SUP.pdf", max_age_jours=90)
    txt = pdf.with_suffix(".txt")
    if not txt.exists() or txt.stat().st_mtime < pdf.stat().st_mtime:
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True, stderr=subprocess.DEVNULL)
    return txt.read_text(encoding="utf-8", errors="replace").split("\f")


def _bloc(texte: str, debut: str, fin: str) -> str | None:
    m = re.search(rf"{debut}[^\n]*\n(.*?)(?:{fin})", texte, re.S | re.I)
    if not m:
        return None
    lignes = []
    for l in m.group(1).splitlines():
        l = re.sub(r"\s+", " ", l).strip(" -")
        if l and not re.search(r"PLUi approuvé|Dernière actualisation|^ANNEXES|SERVITUDES D|^PUBLIQUE$|^-?\d+ -$", l):
            lignes.append(l)
    return "\n".join(lignes) or None


def categories(communes: dict[str, str]) -> tuple[list[dict], list[tuple[str, str]]]:
    """Fiches de la liste 1A1 : références, services, plan et communes citées."""
    pages = _pages_liste()
    with (REF / "categories_1A1.csv").open(encoding="utf-8") as f:
        cats = list(csv.DictReader(f, delimiter=";"))
    with (REF / "effets_sup.csv").open(encoding="utf-8") as f:
        effets = {l["code"]: l for l in csv.DictReader(f, delimiter=";")}
    # Les noms les plus longs d'abord : « Le Pont-de-Claix » ne doit pas compter pour Claix.
    noms = sorted(((_normaliser(n), i) for i, n in communes.items()), key=lambda x: -len(x[0]))
    lignes, cites = [], []
    for k, c in enumerate(cats):
        debut = int(c["page"]) + DECALAGE
        fin = int(cats[k + 1]["page"]) + DECALAGE if k + 1 < len(cats) else len(pages) + 1
        texte = "\n".join(pages[debut - 1:fin - 1])
        refs = _bloc(texte, r"R[ée]f[ée]rences\s*:", r"Services?\s|Gestionnaire|D[ée]nomination")
        serv = _bloc(texte, r"Services?\s+(?:responsables?|gestionnaires?)\s*:?", r"D[ée]nomination|Actes? d")
        if serv:
            serv = "\n".join(l for l in serv.splitlines() if not COORDONNEES.search(l))
        plan = next((re.sub(r"\s+", " ", l).strip(" =>") for l in texte.splitlines()[:12]
                     if re.search(r"report|plan particulier", l, re.I)), None)
        e = effets.get(c["code"], {})
        lignes.append({"code": c["code"], "titre": c["titre"], "page": debut, "references_texte": refs,
                       "services": serv, "plan": plan, "effet": e.get("effet"), "resume": e.get("resume"),
                       "document": e.get("document"), "document_page": int(e["page"]) if e.get("page") else None})
        denom = re.split(r"D[ée]nomination ou lieu d.application", texte, maxsplit=1, flags=re.I)
        reste = _normaliser(denom[1] if len(denom) > 1 else texte)
        for nom, insee in noms:
            if nom in reste:
                cites.append((c["code"], insee))
                reste = reste.replace(nom, " ")
    return lignes, cites


def _wfs(couche: str, partitions: list[str], proprietes: list[str] | None = None) -> list[dict]:
    liste = ",".join(f"'{p}'" for p in partitions)
    f = wfs_geojson(couche, DOSSIER / f"{couche.split(':')[1]}.geojson", cql=f"partition IN ({liste})",
                    proprietes=proprietes)
    return json.loads(f.read_text())["features"]


def _date(v: str | None) -> str | None:
    return f"{v[:4]}-{v[4:6]}-{v[6:8]}" if v and re.fullmatch(r"\d{8}", v) else None


def charger() -> None:
    with connexion() as cnx:
        enregistrer_source(
            cnx, source_id="gpu_sup_actes", theme="Urbanisme",
            nom="Servitudes d'utilité publique : générateurs, actes, gestionnaires",
            producteur="Gestionnaires de SUP, diffusé par l'IGN (Géoportail de l'Urbanisme)",
            url="https://data.geopf.fr/wfs/ows (wfs_sup:generateur_sup_*, servitude, servitude_acte_sup, acte_sup, gestionnaire_sup)",
            licence="Licence Ouverte 2.0", format="WFS 2.0, GeoJSON EPSG:2154",
            remarque="Gestionnaire : nom de l'organisme seul. Actes : lien vers le PDF publié sur le GPU.")
        enregistrer_source(
            cnx, source_id="gam_liste_sup", theme="Urbanisme",
            nom="PLUi, annexe 1A1, liste récapitulative des servitudes d'utilité publique",
            producteur="Grenoble-Alpes Métropole", url=LISTE, licence="Document public, sans licence indiquée",
            version="Mise à jour n°9 du 22 juillet 2026", format="PDF",
            remarque="Titres transcrits du sommaire ; références, services et communes extraits du texte")
        cnx.commit()
        with cnx.cursor() as cur:
            cur.execute("SELECT insee, nom FROM ref.commune")
            communes = dict(cur.fetchall())
        with journal(cnx, "gam_liste_sup") as etat, cnx.cursor() as cur:
            cats, cites = categories(communes)
            cur.execute("DELETE FROM ref.sup_categorie_commune")
            cur.execute("DELETE FROM ref.sup_categorie")
            for c in cats:
                cur.execute(f"INSERT INTO ref.sup_categorie ({', '.join(c)}) VALUES ({', '.join(['%s'] * len(c))})",
                            list(c.values()))
            cur.executemany("INSERT INTO ref.sup_categorie_commune VALUES (%s, %s)", cites)
            etat["lignes"] = len(cats)
            log.info("Liste 1A1 : %s catégories, %s couples catégorie-commune", len(cats), len(cites))
        with journal(cnx, "gpu_sup_actes") as etat, cnx.cursor() as cur:
            cur.execute("SELECT DISTINCT partition FROM planif.servitude ORDER BY 1")
            partitions = [r[0] for r in cur.fetchall()]
            cur.execute("DELETE FROM planif.sup_generateur")
            n = 0
            for g in "slp":
                f = wfs_geojson(f"wfs_sup:generateur_sup_{g}", DOSSIER / f"generateur_{g}.geojson",
                                cql="partition IN ({})".format(",".join(f"'{p}'" for p in partitions)))
                if not json.loads(f.read_text())["features"]:
                    continue
                cnx.commit()
                ogr_vers_pg(f, "planif._stg_gen", srs_source="EPSG:2154")
                cur.execute(f"""INSERT INTO planif.sup_generateur
                                SELECT gid, '{g}', partition, idgen, idsup, nomgen, typegen, modegenere, nomsuplitt, geom
                                FROM planif._stg_gen ON CONFLICT DO NOTHING""")
                n += cur.rowcount
                cur.execute("DROP TABLE planif._stg_gen")
            cur.execute("DELETE FROM planif.sup_servitude")
            for o in _wfs("wfs_sup:servitude", partitions,
                          ["partition", "idsup", "idgest", "nomsuplitt", "categorie", "datemaj"]):
                p = o["properties"]
                cur.execute("INSERT INTO planif.sup_servitude VALUES (%s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING",
                            (p["partition"], p["idsup"], p["idgest"], p["nomsuplitt"] or None, p["categorie"], p["datemaj"]))
            liens: dict[tuple[str, str], list[str]] = {}
            for o in _wfs("wfs_sup:servitude_acte_sup", partitions, ["partition", "idsup", "idacte"]):
                p = o["properties"]
                liens.setdefault((p["partition"], p["idacte"]), []).append(p["idsup"])
            cur.execute("DELETE FROM planif.sup_acte")
            for o in _wfs("wfs_sup:acte_sup", partitions,
                          ["partition", "gpu_doc_id", "idacte", "nomacte", "typeacte", "decision", "datedecis", "fichier"]):
                p = o["properties"]
                url = f"{ANNEXES_GPU}/{p['partition']}/{p['gpu_doc_id']}/{p['fichier']}" if p.get("fichier") else None
                for idsup in liens.get((p["partition"], p["idacte"]), []):
                    cur.execute("INSERT INTO planif.sup_acte VALUES (%s, %s, %s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING",
                                (p["partition"], p["idacte"], idsup, p["nomacte"], p["typeacte"], p["decision"],
                                 _date(p["datedecis"]), url))
            cur.execute("DELETE FROM planif.sup_gestionnaire")
            for o in _wfs("wfs_sup:gestionnaire_sup", partitions, ["partition", "idgest", "nomgest"]):
                p = o["properties"]
                cur.execute("INSERT INTO planif.sup_gestionnaire VALUES (%s, %s, %s) ON CONFLICT DO NOTHING",
                            (p["partition"], p["idgest"], p["nomgest"]))
            cur.execute("SELECT count(*) FROM planif.sup_acte")
            etat["lignes"] = n
            log.info("SUP : %s générateurs, %s liens acte", n, cur.fetchone()[0])
