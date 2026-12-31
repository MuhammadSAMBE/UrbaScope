"""Mémoire du PLUi : les 14 versions déposées sur le Géoportail de l'urbanisme depuis 2020.

Le WFS ne sert que la version en vigueur. Les archives CNIG gardent chaque version telle qu'elle a été déposée.
Chaque version est chargée dans son schéma memoire_AAAAMMJJ, avec la structure du schéma planif :
le contrôle CNIG peut ainsi tourner sur chacune sans changement.
Usage : python3 -m etl.python.memoire [telecharger|charger|controler]
"""
from __future__ import annotations

import csv
import re
import sys
import zipfile
from pathlib import Path

import requests
from psycopg import sql

from .commun import BRUT, PARTITION_PLUI, UA, connexion, enregistrer_source, journal, log, ogr_vers_pg, telecharger

API_GPU = "https://www.geoportail-urbanisme.gouv.fr/api/document"
DOSSIER = BRUT / "plui_memoire"
PROCEDURES = Path(__file__).resolve().parents[2] / "ref" / "plui" / "procedures_plui.csv"
TABLEAU = "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/0_Procedure/Tableau_procedures.pdf"
HAUTEURS = PROCEDURES.with_name("hauteur_emprise.csv")
# Couche CNIG, table cible, type d'objet dans memoire_objet.
COUCHES = [("DOC_URBA", "doc_urba", None), ("DOC_URBA_COM", "doc_urba_com", None),
           ("ZONE_URBA", "zone_urba", "z"), ("PRESCRIPTION_SURF", "prescription_surf", "s"),
           ("PRESCRIPTION_LIN", "prescription_lin", "l"), ("PRESCRIPTION_PCT", "prescription_pct", "p")]
TABLES = ["doc_urba", "doc_urba_com", "zone_urba", "prescription_surf", "prescription_lin", "prescription_pct",
          "info_surf", "info_lin", "info_pct"]


def _date_iso(texte: str) -> str:
    """'16/12/2025 10:56:52' devient '2025-12-16 10:56:52', pour trier."""
    jour, heure = texte.split(" ")
    j, m, a = jour.split("/")
    return f"{a}-{m}-{j} {heure}"


def liste_versions() -> list[dict]:
    """Une ligne par date de version, avec le nombre de dépôts.

    Deux dates ont deux dépôts (07/11/2025, 22/07/2026). On garde le dernier déposé (uploadDate) :
    il remplace le précédent sur le Géoportail.
    """
    DOSSIER.mkdir(parents=True, exist_ok=True)
    r = requests.get(API_GPU, params={"partition": PARTITION_PLUI}, headers=UA, timeout=60)
    r.raise_for_status()
    (DOSSIER / "versions.json").write_text(r.text, encoding="utf-8")
    par_date: dict[str, dict] = {}
    for d in r.json():
        date = d["originalName"].rsplit("_", 1)[1]
        d["depots"] = par_date.get(date, {}).get("depots", 0) + 1
        if date not in par_date or _date_iso(d["uploadDate"]) > _date_iso(par_date[date]["uploadDate"]):
            par_date[date] = d
        else:
            par_date[date]["depots"] = d["depots"]
    return [par_date[k] for k in sorted(par_date)]


def archive(version: dict) -> Path:
    nom = version["originalName"]
    return telecharger(f"{API_GPU}/{version['id']}/download/{PARTITION_PLUI}.zip",
                       DOSSIER / f"{nom}_{version['id'][:8]}.zip", max_age_jours=3650)


def telecharger_tout() -> None:
    for v in liste_versions():
        z = archive(v)
        log.info("%s : %.1f Mo", v["originalName"], z.stat().st_size / 1e6)


def comparer_depots() -> dict[str, dict[str, bool]]:
    """Pour une date à plusieurs dépôts, dit si chaque fichier géographique est identique au dépôt retenu."""
    import hashlib
    r = requests.get(API_GPU, params={"partition": PARTITION_PLUI}, headers=UA, timeout=60)
    r.raise_for_status()
    retenus = {v["originalName"]: v["id"] for v in liste_versions()}
    resultat = {}
    for d in r.json():
        if d["id"] == retenus[d["originalName"]]:
            continue
        ecarte = telecharger(f"{API_GPU}/{d['id']}/download/{PARTITION_PLUI}.zip",
                             DOSSIER / "ecartes" / f"{d['originalName']}_{d['id'][:8]}.zip", max_age_jours=3650)
        retenu = archive({"id": retenus[d["originalName"]], "originalName": d["originalName"]})
        empreintes = []
        for z in (ecarte, retenu):
            with zipfile.ZipFile(z) as f:
                empreintes.append({Path(n).name: hashlib.md5(f.read(n)).hexdigest()
                                   for n in f.namelist() if "Donnees_geographiques/" in n and not n.endswith("/")})
        cle = f"{d['originalName']} ({d['id'][:8]} écarté)"
        resultat[cle] = {n: empreintes[0].get(n) == h for n, h in sorted(empreintes[1].items())}
        log.info("%s : %d fichiers identiques sur %d", cle, sum(resultat[cle].values()), len(resultat[cle]))
    return resultat


def _fichiers(zip_: Path) -> dict[str, str]:
    """Chemin de chaque couche CNIG dans l'archive.

    On lit le nom réel : l'archive du 10/03/2023 contient des fichiers datés du 16/12/2022.
    """
    noms = zipfile.ZipFile(zip_).namelist()
    trouves = {}
    for couche, _, geom in COUCHES:
        ext = "shp" if geom else "dbf"
        motif = re.compile(rf"(^|/)\d{{9}}_{couche}_(\d{{8}})\.{ext}$")
        for n in noms:
            if motif.search(n):
                trouves[couche] = n
    return trouves


def _copier(cur, schema: str, table: str) -> None:
    """Copie la table de travail dans la table CNIG, colonne par colonne.

    Les colonnes absentes d'une version restent vides. Une date au format Date du DBF
    est réécrite en AAAAMMJJ : c'est le texte que le standard CNIG attend.
    """
    cur.execute("""SELECT column_name, data_type FROM information_schema.columns
                   WHERE table_schema = %s AND table_name = '_stg'""", (schema,))
    source = dict(cur.fetchall())
    cur.execute("""SELECT column_name FROM information_schema.columns
                   WHERE table_schema = %s AND table_name = %s ORDER BY ordinal_position""", (schema, table))
    cible = [r[0] for r in cur.fetchall()]
    cols, vals = [], []
    for c in cible:
        if c == "gid":
            cols.append(c)
            vals.append(sql.SQL("ogc_fid"))
        elif c == "geom" and "geom" in source:
            cols.append(c)
            vals.append(sql.SQL("geom"))
        elif c in source and c != "geom":
            cols.append(c)
            if source[c] == "date":
                vals.append(sql.SQL("to_char({}, 'YYYYMMDD')").format(sql.Identifier(c)))
            else:
                vals.append(sql.SQL("{}::text").format(sql.Identifier(c)))
    cur.execute(sql.SQL("INSERT INTO {}.{} ({}) SELECT {} FROM {}._stg").format(
        sql.Identifier(schema), sql.Identifier(table), sql.SQL(", ").join(map(sql.Identifier, cols)),
        sql.SQL(", ").join(vals), sql.Identifier(schema)))


def charger_hauteurs(cnx) -> None:
    """Valeurs relues dans le règlement : « libre » veut dire non réglementée, une case vide veut dire illisible."""
    def valeur(texte: str) -> str | None:
        return "Infinity" if texte == "libre" else (texte or None)
    enregistrer_source(
        cnx, source_id="metro_reglement_zone", theme="Urbanisme",
        nom="Règlement écrit du PLUi, un fichier par zone (articles 4.4 et 4.6)", producteur="Grenoble-Alpes Métropole",
        url="https://sitdl.lametro.fr/urba_posplu/Webcarto/Reglement_zonage/", licence="Document public, sans licence indiquée",
        format="PDF", version="Modification n°3 du 26/09/2025 (pied de page des fichiers)")
    with cnx.cursor() as cur, HAUTEURS.open(encoding="utf-8") as f:
        cur.execute("TRUNCATE ref.hauteur_emprise")
        for r in csv.DictReader(f, delimiter=";"):
            cur.execute("INSERT INTO ref.hauteur_emprise VALUES (%s, %s, %s, %s, %s, %s, %s)",
                        (r["libelle"], r["reglement"], valeur(r["hauteur_m"]), int(r["page_hauteur"]),
                         valeur(r["emprise_pct"]), int(r["page_emprise"]), r["note"] or None))


def charger() -> None:
    versions = liste_versions()
    with connexion() as cnx:
        enregistrer_source(
            cnx, source_id="gpu_plui_memoire", theme="Urbanisme",
            nom=f"PLUi de Grenoble-Alpes Métropole, archives CNIG des {len(versions)} versions déposées depuis 2020",
            producteur="Grenoble-Alpes Métropole, diffusé par l'IGN (Géoportail de l'Urbanisme)",
            url=API_GPU + "?partition=" + PARTITION_PLUI, licence="Licence Ouverte 2.0",
            format="ZIP, Shapefile EPSG:2154", version=f"{versions[0]['originalName'][-8:]} à {versions[-1]['originalName'][-8:]}")
        enregistrer_source(
            cnx, source_id="metro_tableau_procedures", theme="Urbanisme",
            nom="Tableau des procédures d'évolution du PLUi", producteur="Grenoble-Alpes Métropole",
            url=TABLEAU, licence="Document public, sans licence indiquée", format="PDF",
            version="actualisé au 15/09/2026")
        cnx.commit()
        with journal(cnx, "gpu_plui_memoire") as etat:
            with cnx.cursor() as cur:
                cur.execute("TRUNCATE planif.memoire_version, planif.memoire_procedure, planif.memoire_objet")
                with PROCEDURES.open(encoding="utf-8") as f:
                    for r in csv.DictReader(f, delimiter=";"):
                        cur.execute("INSERT INTO planif.memoire_procedure VALUES (%s, %s, %s, %s)",
                                    (r["version"], r["procedure"], r["reglement_graphique"] == "oui", int(r["page"])))
            charger_hauteurs(cnx)
            for v in versions:
                version = v["originalName"][-8:]
                schema = f"memoire_{version}"
                zip_ = archive(v)
                fichiers = _fichiers(zip_)
                with cnx.cursor() as cur:
                    cur.execute(sql.SQL("DROP SCHEMA IF EXISTS {s} CASCADE; CREATE SCHEMA {s}").format(s=sql.Identifier(schema)))
                    for t in TABLES:
                        cur.execute(sql.SQL("CREATE TABLE {}.{} (LIKE planif.{} INCLUDING DEFAULTS)").format(
                            sql.Identifier(schema), sql.Identifier(t), sql.Identifier(t)))
                cnx.commit()
                for couche, table, geom in COUCHES:
                    if couche not in fichiers:
                        log.info("%s : pas de %s dans l'archive", version, couche)
                        continue
                    options = ["-lco", "PRECISION=NO",
                               # Le DBF coupe certains libellés à 254 octets au milieu d'un caractère :
                               # hors COPY, GDAL remplace le caractère coupé au lieu d'échouer.
                               "--config", "PG_USE_COPY", "NO"]
                    if geom:
                        options += ["-nlt", "PROMOTE_TO_MULTI"]
                    ogr_vers_pg(f"/vsizip/{zip_}/{fichiers[couche]}", f"{schema}._stg",
                                srs_source="EPSG:2154" if geom else None, options=options)
                    with cnx.cursor() as cur:
                        _copier(cur, schema, table)
                        log.info("%s %s : %d objets", version, couche, cur.rowcount)
                        if geom:
                            cur.execute(sql.SQL("""
                                INSERT INTO planif.memoire_objet
                                    (version, geom_type, gid, libelle, libelong, typezone, typepsc, stypepsc, txt, urlfic, geom)
                                SELECT %s, %s, gid, libelle, {}, {}, {}, {}, {}, urlfic,
                                       ST_CollectionExtract(ST_MakeValid(geom), {})
                                FROM {}.{}""").format(
                                *(sql.SQL(x) for x in (("libelong", "typezone", "NULL", "NULL", "NULL") if geom == "z"
                                                        else ("NULL", "NULL", "typepsc", "stypepsc", "txt"))),
                                sql.Literal({"z": 3, "s": 3, "l": 2, "p": 1}[geom]),
                                sql.Identifier(schema), sql.Identifier(table)), (version, geom))
                        cur.execute(sql.SQL("DROP TABLE {}._stg").format(sql.Identifier(schema)))
                    cnx.commit()
                with cnx.cursor() as cur:
                    for t in TABLES[2:]:
                        cur.execute(sql.SQL("CREATE INDEX ON {}.{} USING gist (geom)").format(
                            sql.Identifier(schema), sql.Identifier(t)))
                    cur.execute("""INSERT INTO planif.memoire_version
                                   SELECT %s, %s, %s, %s, %s,
                                          count(*) FILTER (WHERE geom_type = 'z'), count(*) FILTER (WHERE geom_type <> 'z')
                                   FROM planif.memoire_objet WHERE version = %s""",
                                (version, v["id"], _date_iso(v["uploadDate"]), v["depots"],
                                 re.search(r"_(\d{8})\.", fichiers["ZONE_URBA"]).group(1), version))
                cnx.commit()
            charger_ecartes(cnx)
            with cnx.cursor() as cur:
                cur.execute("SELECT count(*) FROM planif.memoire_objet")
                etat["lignes"] = cur.fetchone()[0]


def charger_ecartes(cnx) -> None:
    """Zones des dépôts écartés, pour dire à quelle version leur zonage correspond (calcul dans 63_memoire.sql)."""
    r = requests.get(API_GPU, params={"partition": PARTITION_PLUI}, headers=UA, timeout=60)
    r.raise_for_status()
    retenus = {v["id"] for v in liste_versions()}
    with cnx.cursor() as cur:
        cur.execute("TRUNCATE planif.memoire_ecarte_objet")
    for d in r.json():
        if d["id"] in retenus:
            continue
        zip_ = telecharger(f"{API_GPU}/{d['id']}/download/{PARTITION_PLUI}.zip",
                           DOSSIER / "ecartes" / f"{d['originalName']}_{d['id'][:8]}.zip", max_age_jours=3650)
        ogr_vers_pg(f"/vsizip/{zip_}/{_fichiers(zip_)['ZONE_URBA']}", "planif._stg_ecarte", srs_source="EPSG:2154",
                    options=["-nlt", "PROMOTE_TO_MULTI", "--config", "PG_USE_COPY", "NO"])
        with cnx.cursor() as cur:
            cur.execute("""INSERT INTO planif.memoire_ecarte_objet
                           SELECT %s, %s, %s, ogc_fid, libelle, typezone, ST_CollectionExtract(ST_MakeValid(geom), 3)
                           FROM planif._stg_ecarte""",
                        (d["id"], d["originalName"][-8:], _date_iso(d["uploadDate"])))
            log.info("dépôt écarté %s du %s : %d zones", d["id"][:8], d["uploadDate"], cur.rowcount)
            cur.execute("DROP TABLE planif._stg_ecarte")
        cnx.commit()


def controler_versions(versions: list[str] | None = None) -> None:
    """Contrôle CNIG de chaque version, avec les règles valables pour toutes (planif.memoire_regle_exclue).

    Le contrôle écrit dans planif.anomalie ; ses lignes sont copiées puis retirées dans la même transaction :
    les tuiles de l'espace CNIG ne montrent que le PLUi en vigueur.
    """
    with connexion() as cnx:
        with cnx.cursor() as cur:
            cur.execute("SELECT version FROM planif.memoire_version ORDER BY version")
            toutes = [r[0] for r in cur.fetchall()]
        for v in versions or toutes:
            jeu = f"memoire_{v}"
            with cnx.cursor() as cur:
                cur.execute("SELECT sum(nb) FROM planif.controler(%s, %s)", (jeu, jeu))
                total = cur.fetchone()[0]
                cur.execute("DELETE FROM planif.memoire_anomalie WHERE version = %s", (v,))
                # Un couple de codes est faux s'il manque aux deux listes, celle de la v2017d et celle de la v2024.
                cur.execute("""
                    INSERT INTO planif.memoire_anomalie (version, regle, couche, gid, valeur, message, insee, cle, point)
                    SELECT %(v)s, a.regle, a.couche, a.gid, a.valeur, a.message, a.insee,
                           a.regle || '|' || a.couche || '|' || CASE
                               WHEN a.geom IS NOT NULL THEN md5(ST_AsBinary(ST_Normalize(ST_SnapToGrid(a.geom, 0.01))))
                               WHEN a.couche = 'DOC_URBA' THEN '' ELSE coalesce(a.valeur, '') END,
                           ST_PointOnSurface(ST_MakeValid(a.geom))
                    FROM planif.anomalie a
                    WHERE a.jeu = %(jeu)s
                      AND a.regle NOT IN (SELECT code FROM planif.memoire_regle_exclue)
                      AND NOT (a.regle IN ('P02', 'I02') AND EXISTS (
                          SELECT 1 FROM ref.cnig_code k WHERE k.standard = '2017d'
                             AND k.liste = CASE a.regle WHEN 'P02' THEN 'typepsc' ELSE 'typeinf' END
                             AND k.code || '-' || k.sous_code = a.valeur))""", {"v": v, "jeu": jeu})
                gardees = cur.rowcount
                cur.execute("DELETE FROM planif.anomalie WHERE jeu = %s", (jeu,))
                cur.execute("DELETE FROM planif.controle_bilan WHERE jeu = %s", (jeu,))
            cnx.commit()
            log.info("contrôle %s : %d anomalies, %d sur les règles communes", v, total or 0, gardees)


def hauteurs() -> None:
    with connexion() as cnx:
        charger_hauteurs(cnx)
        cnx.commit()


if __name__ == "__main__":
    {"telecharger": telecharger_tout, "charger": charger, "depots": comparer_depots,
     "hauteurs": hauteurs, "controler": controler_versions}[sys.argv[1] if len(sys.argv) > 1 else "charger"]()
