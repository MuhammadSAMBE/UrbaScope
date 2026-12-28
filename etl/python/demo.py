"""Prépare les fichiers de la démo publique : PMTiles et JSON dans web/public/demo/.

La démo n'a ni base ni API. Les fiches parcelles sont précalculées par commune.
GitHub Pages limite un fichier à 100 Mo : la taille de chaque fichier est contrôlée.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import zipfile
from collections import defaultdict
from pathlib import Path

from .commun import DONNEES, connexion, dsn_ogr, log

SORTIE = Path(__file__).resolve().parents[2] / "web" / "public" / "demo"
TRAVAIL = DONNEES / "demo"
MAX_OCTETS = 95 * 1024 * 1024

# Couches de plui.pmtiles : requête, zoom minimal. Les colonnes suivent celles servies par Martin.
COUCHES = {
    "commune": ("SELECT insee, nom, pilote, geom FROM diffusion.commune", 0),
    "zone_urba": ("SELECT gid, libelle, libelong, typezone, insee, surface_m2, geom FROM diffusion.zone_urba", 9),
    "prescription_surf": ("SELECT gid, libelle, txt, typepsc, stypepsc, libelle_cnig, geom FROM diffusion.prescription_surf", 12),
    "prescription_lin": ("SELECT gid, libelle, txt, typepsc, stypepsc, libelle_cnig, geom FROM diffusion.prescription_lin", 13),
    "prescription_pct": ("SELECT gid, libelle, txt, typepsc, stypepsc, libelle_cnig, geom FROM diffusion.prescription_pct", 14),
    "servitude": ("SELECT gid, categorie, nomsuplitt, typeass, geom FROM diffusion.servitude", 10),
}


def _pmtiles(nom: str, couches: dict[str, tuple[str, int]], maxzoom: int) -> Path:
    gpkg = TRAVAIL / f"{nom}.gpkg"
    gpkg.unlink(missing_ok=True)
    for couche, (sql, _) in couches.items():
        subprocess.run(["ogr2ogr", "-f", "GPKG", str(gpkg), dsn_ogr(), "-sql", sql, "-nln", couche,
                        "-a_srs", "EPSG:3857", "-update" if gpkg.exists() else "-overwrite"], check=True)
    sortie = SORTIE / f"{nom}.pmtiles"
    sortie.unlink(missing_ok=True)
    conf = {c: {"minzoom": z, "maxzoom": maxzoom} for c, (_, z) in couches.items()}
    zmin = min(z for _, z in couches.values())
    subprocess.run(["ogr2ogr", "-f", "PMTiles", str(sortie), str(gpkg), "-dsco", f"MINZOOM={zmin}",
                    "-dsco", f"MAXZOOM={maxzoom}", "-dsco", f"CONF={json.dumps(conf)}",
                    "-dsco", "MAX_SIZE=1000000", "-dsco", "MAX_FEATURES=400000"], check=True)
    log.info("%s : %.1f Mo", sortie.name, sortie.stat().st_size / 1e6)
    return sortie


def _ecrire(chemin: Path, donnees) -> None:
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(json.dumps(donnees, ensure_ascii=False, separators=(",", ":"), default=str), encoding="utf-8")


def _sources(cnx) -> None:
    """Registre des sources, réécrit à chaque étape : une étape partielle peut en ajouter."""
    with cnx.cursor() as cur:
        cur.execute("SELECT row_to_json(s) FROM ref.source s ORDER BY theme, nom")
        _ecrire(SORTIE / "sources.json", [r[0] for r in cur.fetchall()])


def _json(cnx) -> None:
    with cnx.cursor() as cur:
        cur.execute("""SELECT insee, nom, pilote, ARRAY[ST_XMin(b), ST_YMin(b), ST_XMax(b), ST_YMax(b)]
                       FROM (SELECT insee, nom, pilote, Box2D(ST_Transform(geom, 4326)) b FROM ref.commune) c ORDER BY nom""")
        _ecrire(SORTIE / "communes.json", [{"insee": i, "nom": n, "pilote": p, "bbox": [round(v, 5) for v in b]}
                                           for i, n, p, b in cur.fetchall()])
    _sources(cnx)
    with cnx.cursor() as cur:
        # Dictionnaire : chaque zone, prescription ou servitude distincte reçoit un numéro.
        cur.execute("SELECT idurba, datappro, nomproc, nomreg, urlplan, siteweb FROM diffusion.doc_urba LIMIT 1")
        doc = dict(zip(["idurba", "datappro", "nomproc", "nomreg", "urlplan", "siteweb"], cur.fetchone()))
        zones, psc, sup = {}, {}, {}
        fiches: dict[str, dict] = defaultdict(dict)

        cur.execute("""SELECT idu::text, insee, section, numero, contenance, round(ST_Area(geom))::int,
                              ARRAY[ST_XMin(b), ST_YMin(b), ST_XMax(b), ST_YMax(b)]
                       FROM foncier.parcelle, LATERAL (SELECT Box2D(ST_Transform(geom, 4326)) b) x""")
        for idu, insee, s, n, c, a, b in cur.fetchall():
            fiches[insee][idu] = {"s": s, "n": n, "c": c, "a": a, "b": [round(v, 6) for v in b], "z": [], "p": [], "v": []}

        cur.execute("""SELECT idu, insee, libelle, libelong, typezone, urlfic, round(surface_m2)::int, round(part::numeric, 4)
                       FROM diffusion.parcelle_zone JOIN foncier.parcelle USING (idu) ORDER BY idu, part DESC""")
        for idu, insee, *cle, surface, part in cur.fetchall():
            i = zones.setdefault(tuple(cle), len(zones))
            fiches[insee][idu.strip()]["z"].append([i, float(part), surface])

        # Mêmes seuils que l'API : 1 m² pour les surfaces, 0,5 m pour les lignes.
        cur.execute("""SELECT p.idu::text, p.insee, x.geom_type, x.libelle, x.txt, x.typepsc, x.stypepsc, x.urlfic,
                              coalesce(c.libelle, 'Code absent du standard'),
                              CASE WHEN x.geom_type = 's' THEN round(ST_Area(ST_Intersection(x.geom, p.geom)))::int END
                       FROM foncier.parcelle p
                       JOIN diffusion.prescription_l93 x ON ST_Intersects(x.geom, p.geom)
                       LEFT JOIN ref.cnig_code c ON c.standard = '2024-2025-06' AND c.liste = 'typepsc'
                                                AND c.code = x.typepsc AND c.sous_code = x.stypepsc
                       WHERE (x.geom_type <> 's' OR ST_Area(ST_Intersection(x.geom, p.geom)) >= 1)
                         AND (x.geom_type <> 'l' OR ST_Length(ST_Intersection(x.geom, p.geom)) >= 0.5)""")
        for idu, insee, *cle, surface in cur.fetchall():
            i = psc.setdefault(tuple(cle), len(psc))
            fiches[insee][idu]["p"].append([i, surface])

        cur.execute("""SELECT DISTINCT ps.idu, left(ps.idu, 5), ps.categorie, ps.nomsuplitt, ps.typeass
                       FROM diffusion.parcelle_servitude ps""")
        for idu, insee, *cle in cur.fetchall():
            i = sup.setdefault(tuple(cle), len(sup))
            fiches[insee][idu]["v"].append(i)

    dico = {
        "zones": [dict(zip(["libelle", "libelong", "typezone", "urlfic"], k)) for k in zones],
        "psc": [dict(zip(["geom_type", "libelle", "txt", "typepsc", "stypepsc", "urlfic", "libelle_cnig"], k)) for k in psc],
        "sup": [dict(zip(["categorie", "nomsuplitt", "typeass"], k)) | {"fichier": None} for k in sup],
        "document": doc,
    }
    _ecrire(SORTIE / "dictionnaire.json", dico)
    for insee, table in fiches.items():
        _ecrire(SORTIE / "fiches" / f"{insee}.json", table)
    log.info("fiches : %d communes, %d parcelles", len(fiches), sum(len(t) for t in fiches.values()))


COUCHES_CONTROLE = {
    "anomalie": ("SELECT id, jeu, regle, gravite, couche, gid, insee, geom FROM diffusion.anomalie", 11),
    "anomalie_repere": ("SELECT id, jeu, regle, gravite, couche, insee, geom FROM diffusion.anomalie_repere", 0),
    "zone_controle": ("SELECT gid, libelle, typezone, insee, nb_plui, nb_migration, regles_plui, regles_migration, geom"
                      " FROM diffusion.zone_controle", 9),
}


def controle() -> None:
    """Espace 2 : tuiles, bilans, listes et exports précalculés.

    Les fonctions de l'API sont appelées telles quelles : la démo reçoit les mêmes données.
    """
    from api.routes import controle as api
    dossier = SORTIE / "controle"
    if dossier.exists():
        shutil.rmtree(dossier)
    TRAVAIL.mkdir(parents=True, exist_ok=True)
    _pmtiles("controle", COUCHES_CONTROLE, 15)
    _ecrire(dossier / "jeux.json", api.jeux())
    _ecrire(dossier / "regles.json", api.regles())
    for jeu in api.JEUX:
        _ecrire(dossier / f"bilan_{jeu}.json", api.bilan(jeu))
        liste = api.anomalies(jeu, None, None, None, None, limite=10**7, decalage=0)["anomalies"]
        for a in liste:
            a["bbox"] = [round(v, 6) for v in a["bbox"]] if a["bbox"] else None
        _ecrire(dossier / f"anomalies_{jeu}.json", liste)
        # Zip : le GeoPackage du PLUi pèse 38 Mo, 20 Mo compressé.
        with zipfile.ZipFile(dossier / f"anomalies_{jeu}.gpkg.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            z.writestr(f"anomalies_{jeu}.gpkg", api.export_gpkg(jeu, None, None, None, None).body)
    _ecrire(dossier / "migration.json", api.migration())
    for r in api.migration()["regles"]:
        _ecrire(dossier / f"journal_{r['code']}.json", api.journal(r["code"], limite=50, decalage=0))
    log.info("contrôle : %.1f Mo", sum(f.stat().st_size for f in dossier.rglob("*")) / 1e6)
    from api.db import fermer
    fermer()


COUCHES_FONCIER = {
    "parcelle_candidate": ("SELECT idu, insee, surface_m2, bati_pct, pente_pct, pente_inconnue, largeur_m, entoure, typezone, zone_libelle, emprise, "
                           "inconstructible_pct, emplacement_reserve, oap, paysage, risque, patrimoine, geom FROM diffusion.parcelle_candidate", 13),
}


def foncier() -> None:
    """Espace 3 : prix agrégés, hypothèses, table des candidats pour compter dans le navigateur.

    Les prix viennent de diffusion.dvf_prix, déjà soumis au seuil de 5 ventes. Aucune vente n'est exportée.
    """
    from api.routes import foncier as api
    dossier = SORTIE / "foncier"
    if dossier.exists():
        shutil.rmtree(dossier)
    TRAVAIL.mkdir(parents=True, exist_ok=True)
    _pmtiles("foncier", COUCHES_FONCIER, 16)
    groupes = []
    for niveau in ("metropole", "commune", "typezone", "zone"):
        groupes += api.prix(niveau, None, None, True, None)["groupes"]
    assert all(g["nb"] >= 5 for g in groupes), "groupe DVF de moins de 5 ventes"
    _ecrire(dossier / "prix.json", groupes)
    _ecrire(dossier / "bilan.json", api.prix_bilan())
    _ecrire(dossier / "hypotheses.json", api.hypotheses())
    with connexion() as cnx, cnx.cursor() as cur:
        cur.execute("""SELECT insee, surface_m2, bati_pct, CASE WHEN pente_inconnue THEN -1 ELSE pente_pct END, typezone, emprise,
                              inconstructible_pct, emplacement_reserve, oap, paysage, risque, patrimoine, entoure,
                              largeur_m, round(ST_X(p)::numeric, 5)::float, round(ST_Y(p)::numeric, 5)::float
                       FROM (SELECT *, ST_Transform(ST_PointOnSurface(geom), 4326) AS p FROM diffusion.parcelle_candidate) c
                       ORDER BY insee, idu""")
        rangs = cur.fetchall()
        _sources(cnx)
    index: dict[str, dict[str, int]] = {"communes": {}, "zones": {}, "emprises": {}}
    def code(liste: str, v: str) -> int:
        return index[liste].setdefault(v, len(index[liste]))
    table: dict[str, list] = {k: [] for k in ("insee", "surface", "bati", "pente", "largeur", "zone", "emprise", "inconstructible", "drapeaux", "lon", "lat")}
    for r in rangs:
        table["insee"].append(code("communes", r[0]))
        table["surface"].append(r[1])
        table["bati"].append(r[2])
        table["pente"].append(r[3])
        table["zone"].append(code("zones", r[4]))
        table["emprise"].append(code("emprises", r[5]))
        table["inconstructible"].append(r[6])
        # Bits dans l'ordre de BITS de web/src/donnees/foncier.ts : ER, OAP, paysage, risque, patrimoine, entoure.
        table["drapeaux"].append(sum(1 << i for i, v in enumerate(r[7:13]) if v))
        table["largeur"].append(r[13])
        table["lon"].append(r[14])
        table["lat"].append(r[15])
    _ecrire(dossier / "candidats.json", {**{k: list(v) for k, v in index.items()}, **table})
    log.info("foncier : %d candidats, %.1f Mo", len(rangs), sum(f.stat().st_size for f in dossier.rglob("*")) / 1e6)
    from api.db import fermer
    fermer()


def ads() -> None:
    """Espace 4 : carreaux et séries Sitadel, règles d'alerte, dossiers fictifs.

    Les fonctions de l'API produisent les fichiers : la démo et le mode complet lisent les mêmes données.
    """
    from api.routes import ads as api
    dossier = SORTIE / "ads"
    if dossier.exists():
        shutil.rmtree(dossier)
    for f in ("logements", "locaux", "amenager", "demolir"):
        _ecrire(dossier / f"carreaux_{f}.json", api.sitadel_carreaux(f))
        _ecrire(dossier / f"communes_{f}.json", api.sitadel_communes(f, None))
    _ecrire(dossier / "precision.json", api.sitadel_precision())
    _ecrire(dossier / "regles.json", api.regles())
    liste = api.dossiers(None, None, None, False)
    _ecrire(dossier / "dossiers.json", liste)
    _ecrire(dossier / "details.json", {str(d["id"]): api.dossier(d["id"]) for d in liste["dossiers"]})
    with connexion() as cnx:
        _sources(cnx)
    log.info("ads : %d dossiers fictifs, %.1f Mo", len(liste["dossiers"]), sum(f.stat().st_size for f in dossier.rglob("*")) / 1e6)
    from api.db import fermer
    fermer()


def sobriete() -> None:
    """Espace 5 : bilan par commune, flux annuels par commune et destination, textes de loi."""
    from api.routes import sobriete as api
    from api.db import lignes
    dossier = SORTIE / "sobriete"
    if dossier.exists():
        shutil.rmtree(dossier)
    _ecrire(dossier / "communes.json", api.communes())
    _ecrire(dossier / "flux.json", lignes("SELECT insee, annee, usage, surface_ha FROM diffusion.conso_annuelle ORDER BY insee, annee, usage"))
    _ecrire(dossier / "textes.json", api.textes())
    with connexion() as cnx:
        _sources(cnx)
    log.info("sobriété : %.1f Mo", sum(f.stat().st_size for f in dossier.rglob("*")) / 1e6)
    from api.db import fermer
    fermer()


def main(etapes: list[str]) -> None:
    if not etapes:
        if SORTIE.exists():
            shutil.rmtree(SORTIE)
        SORTIE.mkdir(parents=True)
        TRAVAIL.mkdir(parents=True, exist_ok=True)
        _pmtiles("plui", COUCHES, 15)
        _pmtiles("parcelles", {"parcelle": ("SELECT idu, insee, section, numero, contenance, geom FROM diffusion.parcelle", 15)}, 16)
        with connexion() as cnx:
            _json(cnx)
    if not etapes or "controle" in etapes:
        controle()
    if not etapes or "foncier" in etapes:
        foncier()
    if not etapes or "ads" in etapes:
        ads()
    if not etapes or "sobriete" in etapes:
        sobriete()
    trop_gros = [f for f in SORTIE.rglob("*") if f.is_file() and f.stat().st_size > MAX_OCTETS]
    total = sum(f.stat().st_size for f in SORTIE.rglob("*") if f.is_file())
    log.info("démo : %.1f Mo au total", total / 1e6)
    if trop_gros:
        raise SystemExit(f"Fichiers trop gros pour GitHub Pages : {trop_gros}")


if __name__ == "__main__":
    import sys
    main(sys.argv[1:])
