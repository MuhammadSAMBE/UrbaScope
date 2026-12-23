"""Communes (ADMIN EXPRESS), codes CNIG, parcelles (cadastre Etalab), servitudes (GPU)."""
from __future__ import annotations

import csv
import json
from pathlib import Path

from .commun import (BRUT, PILOTE, connexion, enregistrer_source, journal, log, ogr_vers_pg, telecharger,
                     wfs_geojson)

REF_CNIG = Path(__file__).resolve().parents[2] / "ref" / "cnig"


def communes() -> None:
    """Les 49 communes viennent de doc_urba_com : le périmètre suit le document, pas une liste écrite à la main."""
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="ign_adminexpress", theme="Référentiel", nom="ADMIN EXPRESS COG, communes",
                           producteur="IGN", url="https://data.geopf.fr/wfs/ows (ADMINEXPRESS-COG.LATEST:commune)",
                           licence="Licence Ouverte 2.0", format="WFS, GeoJSON EPSG:2154")
        cnx.commit()
        with journal(cnx, "ign_adminexpress") as etat, cnx.cursor() as cur:
            cur.execute("SELECT insee FROM planif.doc_urba_com ORDER BY insee")
            codes = [r[0] for r in cur.fetchall()]
            if not codes:
                raise RuntimeError("doc_urba_com est vide : charger le PLUi d'abord")
            cql = "code_insee IN (" + ",".join(f"'{c}'" for c in codes) + ")"
            f = wfs_geojson("ADMINEXPRESS-COG.LATEST:commune", BRUT / "ref" / "communes.geojson", cql=cql, tri="cleabs",
                            max_age_jours=30)
            objets = json.loads(f.read_text())["features"]
            ogr_vers_pg(f, "ref._stg_commune", srs_source="EPSG:2154")
            cur.execute("DELETE FROM ref.commune")
            cur.execute("""INSERT INTO ref.commune (insee, nom, pilote, geom)
                           SELECT code_insee, nom_officiel, code_insee = ANY(%s), ST_Multi(geom)
                           FROM ref._stg_commune""", (list(PILOTE),))
            cur.execute("DROP TABLE ref._stg_commune")
            cur.execute("UPDATE ref.source SET nb_objets = %s WHERE source_id = 'ign_adminexpress'", (len(objets),))
            etat["lignes"] = len(objets)


def codes_cnig() -> None:
    """Listes de codes extraites des PDF par scripts/extraire_codes_cnig.py."""
    with connexion() as cnx, cnx.cursor() as cur:
        cur.execute("DELETE FROM ref.cnig_code")
        n = 0
        for standard, page_zone in (("2024-2025-06", 26), ("2017d", 2)):
            # ZoneUrbaType : liste identique dans les deux PDF (U, AUc, AUs, A, N), libellés du registre.
            with (REF_CNIG / "260827_ZoneUrbaType.csv").open(encoding="utf-8") as fz:
                for ligne in csv.DictReader(fz):
                    cur.execute("INSERT INTO ref.cnig_code VALUES (%s, 'typezone', %s, '', %s, 'S', %s)",
                                (standard, ligne["Code"], ligne["Libellé"], page_zone))
                    n += 1
            for liste, nom in (("typepsc", "prescription"), ("typeinf", "information")):
                with (REF_CNIG / f"codes_{nom}_{standard}.csv").open(encoding="utf-8") as fc:
                    for ligne in csv.DictReader(fc):
                        cur.execute("INSERT INTO ref.cnig_code VALUES (%s, %s, %s, %s, %s, %s, %s)",
                                    (standard, liste, ligne["code"], ligne["sous_code"], ligne["libelle"],
                                     ligne["geometries"] or None, int(ligne["page"])))
                        n += 1
        # Listes simples : seulement pour la version en vigueur, utile au contrôle.
        with (REF_CNIG / "codes_enumerations_2024-2025-06.csv").open(encoding="utf-8") as fe:
            for ligne in csv.DictReader(fe):
                cur.execute("""INSERT INTO ref.cnig_code (standard, liste, code, libelle, page, numero)
                               VALUES ('2024-2025-06', %s, %s, %s, %s, %s)""",
                            (ligne["liste"], ligne["code"], ligne["libelle"], int(ligne["page"]),
                             ligne["numero"] == "oui" if ligne["liste"] == "nomproc" else None))
                n += 1
        cnx.commit()
        log.info("codes CNIG : %d", n)


def parcelles(insee: list[str] | None = None) -> None:
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="etalab_cadastre", theme="Foncier", nom="Parcelles du cadastre",
                           producteur="DGFiP, diffusé par Etalab",
                           url="https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/communes/",
                           licence="Licence Ouverte 2.0", format="GeoJSON gz par commune")
        cnx.commit()
        with journal(cnx, "etalab_cadastre") as etat:
            with cnx.cursor() as cur:
                cur.execute("SELECT insee FROM ref.commune ORDER BY insee")
                codes = insee or [r[0] for r in cur.fetchall()]
            total = 0
            for code in codes:
                url = (f"https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/communes/"
                       f"{code[:2]}/{code}/cadastre-{code}-parcelles.json.gz")
                f = telecharger(url, BRUT / "cadastre" / f"{code}.json.gz", max_age_jours=30)
                cnx.commit()
                ogr_vers_pg(f"/vsigzip/{f}", "foncier._stg_parcelle", srs_source="EPSG:4326")
                with cnx.cursor() as cur:
                    cur.execute("DELETE FROM foncier.parcelle WHERE insee = %s", (code,))
                    # ST_MakeValid : quelques parcelles Etalab ont des auto-intersections.
                    cur.execute("""INSERT INTO foncier.parcelle (idu, insee, prefixe, section, numero, contenance, maj, geom)
                                   SELECT id, commune, prefixe, section, numero, contenance, updated::date,
                                          ST_Multi(ST_CollectionExtract(ST_MakeValid(geom), 3))
                                   FROM foncier._stg_parcelle
                                   ON CONFLICT (idu) DO NOTHING""")
                    total += cur.rowcount
                    cur.execute("DROP TABLE foncier._stg_parcelle")
                cnx.commit()
            with cnx.cursor() as cur:
                cur.execute("""UPDATE ref.source SET nb_objets = (SELECT count(*) FROM foncier.parcelle),
                               version = 'millésime latest (2026-09-01 au 23/12/2026)' WHERE source_id = 'etalab_cadastre'""")
            etat["lignes"] = total


def communes_cadastre() -> None:
    """Limites communales du cadastre, même millésime que les parcelles."""
    with connexion() as cnx:
        with journal(cnx, "etalab_cadastre_communes") as etat:
            with cnx.cursor() as cur:
                cur.execute("SELECT insee FROM ref.commune ORDER BY insee")
                codes = [r[0] for r in cur.fetchall()]
            for code in codes:
                url = (f"https://cadastre.data.gouv.fr/data/etalab-cadastre/latest/geojson/communes/"
                       f"{code[:2]}/{code}/cadastre-{code}-communes.json.gz")
                f = telecharger(url, BRUT / "cadastre" / f"{code}_communes.json.gz", max_age_jours=30)
                ogr_vers_pg(f"/vsigzip/{f}", "ref._stg_commune_cadastre", srs_source="EPSG:4326")
                with cnx.cursor() as cur:
                    cur.execute("DELETE FROM ref.commune_cadastre WHERE insee = %s", (code,))
                    cur.execute("""INSERT INTO ref.commune_cadastre (insee, geom)
                                   SELECT %s, ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_Union(geom)), 3))
                                   FROM ref._stg_commune_cadastre""", (code,))
                    cur.execute("DROP TABLE ref._stg_commune_cadastre")
                cnx.commit()
            etat["lignes"] = len(codes)


def servitudes() -> None:
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="gpu_sup", theme="Urbanisme", nom="Servitudes d'utilité publique (assiettes)",
                           producteur="Gestionnaires de SUP, diffusé par l'IGN (Géoportail de l'Urbanisme)",
                           url="https://data.geopf.fr/wfs/ows (wfs_sup:assiette_sup_s, _l, _p)",
                           licence="Licence Ouverte 2.0", format="WFS 2.0, GeoJSON EPSG:2154")
        cnx.commit()
        with journal(cnx, "gpu_sup") as etat:
            with cnx.cursor() as cur:
                cur.execute("SELECT ST_XMin(e), ST_YMin(e), ST_XMax(e), ST_YMax(e) FROM (SELECT ST_Extent(geom) e FROM ref.commune) s")
                xmin, ymin, xmax, ymax = cur.fetchone()
            bbox = f"{xmin:.0f},{ymin:.0f},{xmax:.0f},{ymax:.0f},urn:ogc:def:crs:EPSG::2154"
            total = 0
            with cnx.cursor() as cur:
                cur.execute("DELETE FROM planif.servitude")
            for g in "slp":
                f = wfs_geojson(f"wfs_sup:assiette_sup_{g}", BRUT / "sup" / f"assiette_{g}.geojson", bbox=bbox)
                if not json.loads(f.read_text())["features"]:
                    continue
                cnx.commit()
                ogr_vers_pg(f, "planif._stg_sup", srs_source="EPSG:2154")
                with cnx.cursor() as cur:
                    # La BBOX ramène aussi des assiettes voisines : on garde celles qui touchent une commune.
                    cur.execute(f"""INSERT INTO planif.servitude (gid, geom_type, suptype, partition, idass, nomass, typeass,
                                       idgen, nomsuplitt, fichier, geom)
                                    SELECT s.gid, '{g}', s.suptype, s.partition, s.idass, s.nomass, s.typeass, s.idgen,
                                           s.nomsuplitt, s.fichier, s.geom
                                    FROM planif._stg_sup s
                                    WHERE EXISTS (SELECT 1 FROM ref.commune c WHERE ST_Intersects(c.geom, s.geom))
                                    ON CONFLICT DO NOTHING""")
                    total += cur.rowcount
                    cur.execute("DROP TABLE planif._stg_sup")
            with cnx.cursor() as cur:
                cur.execute("UPDATE ref.source SET nb_objets = %s WHERE source_id = 'gpu_sup'", (total,))
            etat["lignes"] = total
