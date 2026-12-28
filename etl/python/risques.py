"""Bloc D : risques et taxe d'aménagement.

- Séisme, radon, PPR connus : API Géorisques, commune par commune.
- Argiles et secteurs d'information sur les sols : WFS Géorisques.
  Le champ « id » de la couche des argiles est la classe d'exposition : contrôlé contre l'API
  /rga en 10 points (docs/methodes.md).
- Zonage réglementaire des PPRT : WFS de la DDT de l'Isère (open-datara).
  Celui des PPRN n'est pas servi en accès libre : le WFS répond « Unauthorized ».
- Taux de taxe d'aménagement : DGFiP, éléments de taxation votés (application DELTA).
"""
from __future__ import annotations

import datetime as dt
import json
import time

import requests

from .commun import BRUT, UA, connexion, enregistrer_source, journal, log, ogr_vers_pg

API = "https://georisques.gouv.fr/api/v1"
WFS_GR = "https://www.georisques.gouv.fr/services"
WFS_DATARA = "https://datacarto.open-datara.fr/wfs"
TA = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/delta_deliberation_tam_17_01_23"
METROPOLE = "200040715"
ISERE = "223800012"
DOSSIER = BRUT / "risques"


def _get(url: str, **params) -> requests.Response:
    for essai in range(4):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=300)
            r.raise_for_status()
            return r
        except requests.RequestException:
            if essai == 3:
                raise
            time.sleep(5 * (essai + 1))
    raise RuntimeError(url)


def _wfs(url: str, couche: str, bbox: str, nom: str, sortie: str = "geojson") -> str:
    """Couche entière dans l'emprise : ces couches tiennent en une page."""
    f = DOSSIER / f"{nom}.geojson"
    f.parent.mkdir(parents=True, exist_ok=True)
    r = _get(url, service="WFS", version="2.0.0", request="GetFeature", typeNames=couche,
             bbox=f"{bbox},urn:ogc:def:crs:EPSG::2154", srsName="EPSG:2154", outputFormat=sortie)
    f.write_bytes(r.content)
    log.info("%s : %d objets", couche, len(json.loads(r.content)["features"]))
    return str(f)


def _date(v: str | None) -> dt.date | None:
    try:
        return dt.datetime.strptime(v, "%d/%m/%Y").date() if v else None
    except ValueError:
        return None


def communes(cnx) -> None:
    with cnx.cursor() as cur:
        cur.execute("SELECT insee FROM ref.commune ORDER BY insee")
        liste = [r[0] for r in cur.fetchall()]
        cur.execute("DELETE FROM ref.commune_risque")
        cur.execute("DELETE FROM planif.ppr")
        for insee in liste:
            s = (_get(f"{API}/zonage_sismique", code_insee=insee).json().get("data") or [{}])[0]
            rn = (_get(f"{API}/radon", code_insee=insee).json().get("data") or [{}])[0]
            cur.execute("INSERT INTO ref.commune_risque VALUES (%s, %s, %s, %s)",
                        (insee, s.get("code_zone"), s.get("zone_sismicite"), rn.get("classe_potentiel")))
            for famille in ("pprn", "pprt", "pprm"):
                for p in _get(f"{API}/gaspar/{famille}", codeInsee=insee, page_size=50).json().get("content", []):
                    z = p.get("zonageReglementaire") or {}
                    cur.execute("INSERT INTO planif.ppr VALUES (%s, %s, %s, %s, %s, %s, %s, %s) ON CONFLICT DO NOTHING",
                                (p["idGaspar"], insee, famille.upper(), p.get("libPpr"), p.get("modeleProcedure"),
                                 _date(p.get("dateModification")), z.get("zoneRegExists"),
                                 json.dumps(z.get("listTypeReg") or [], ensure_ascii=False)))
        cur.execute("SELECT count(*) FROM planif.ppr")
        log.info("Géorisques : %d communes, %d couples PPR-commune", len(liste), cur.fetchone()[0])


def couches(cnx, bbox: str) -> None:
    with cnx.cursor() as cur:
        f = _wfs(WFS_GR, "ms:ALEARG_REALISE", bbox, "argile")
        cnx.commit()
        ogr_vers_pg(f, "planif._stg", srs_source="EPSG:2154", options=["-nlt", "PROMOTE_TO_MULTI"])
        cur.execute("DELETE FROM planif.argile")
        cur.execute("""INSERT INTO planif.argile SELECT gid::int, id::smallint, ST_Multi(ST_MakeValid(geom))
                       FROM planif._stg WHERE id IN ('1', '2', '3')""")
        f = _wfs(WFS_GR, "ms:SSP_CLASSIF_SIS_GE", bbox, "sis")
        cnx.commit()
        ogr_vers_pg(f, "planif._stg", srs_source="EPSG:2154", options=["-nlt", "PROMOTE_TO_MULTI"])
        cur.execute("DELETE FROM planif.sis")
        # Identifiant d'inventaire parfois vide : on garde alors l'identifiant de l'objet.
        cur.execute("""INSERT INTO planif.sis SELECT coalesce(nullif(id_inventaire_classification, ''), 'objet ' || id),
                              min(nom_etablissement), min(code_insee), ST_Multi(ST_Union(ST_MakeValid(geom)))
                       FROM planif._stg GROUP BY 1""")
        f = _wfs(WFS_DATARA, "n_zone_reg_pprt_s_038", bbox, "pprt_zone")
        cnx.commit()
        ogr_vers_pg(f, "planif._stg", srs_source="EPSG:2154", options=["-nlt", "PROMOTE_TO_MULTI"])
        cur.execute("DELETE FROM planif.pprt_zone")
        cur.execute("""INSERT INTO planif.pprt_zone SELECT gid::int, id_gaspar, nom, codezone, typereg, nullif(urlfic, ''),
                              ST_Multi(ST_MakeValid(geom))
                       FROM planif._stg""")
        cur.execute("DROP TABLE planif._stg")


def _idu(r: dict) -> str | None:
    if not r.get("parcelle") or not r.get("section"):
        return None
    return (f"{r['departement']}{r['commune']:0>3}{(r.get('prefixe') or '0'):0>3}"
            f"{r['section']:0>2}{r['parcelle']:0>4}")


def taxe(cnx) -> int:
    with cnx.cursor() as cur:
        cur.execute("DELETE FROM foncier.ta_taux")
        n = 0
        for siren in (METROPOLE, ISERE):
            r = _get(f"{TA}/exports/json", where=f'siren="{siren}"')
            (DOSSIER / f"ta_{siren}.json").write_bytes(r.content)
            for x in r.json():
                insee = f"{x['departement']}{x['commune']:0>3}" if x.get("commune") else None
                sect = (f"{(x.get('prefixe') or '0'):0>3}{x['section']:0>2}"
                        if x.get("section") and not x.get("parcelle") else None)
                cur.execute("INSERT INTO foncier.ta_taux VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
                            (siren, x["zone_application"], insee, _idu(x), sect, x["date_effet"], x.get("date_fin"),
                             x["taux"], x.get("def_prov")))
                n += 1
        log.info("Taxe d'aménagement : %d lignes", n)
        return n


def charger() -> None:
    with connexion() as cnx:
        enregistrer_source(
            cnx, source_id="georisques_api", theme="Risques", nom="Géorisques, séisme, radon et PPR par commune",
            producteur="Ministère de la Transition écologique, BRGM", url=API + " (zonage_sismique, radon, gaspar/pprn, pprt, pprm)",
            licence="Licence Ouverte 2.0", format="API JSON")
        enregistrer_source(
            cnx, source_id="georisques_wfs", theme="Risques",
            nom="Géorisques, argiles et secteurs d'information sur les sols",
            producteur="BRGM, Ministère de la Transition écologique",
            url=WFS_GR + " (ms:ALEARG_REALISE, ms:SSP_CLASSIF_SIS_GE)", licence="Licence Ouverte 2.0", format="WFS 2.0, GeoJSON")
        enregistrer_source(
            cnx, source_id="ddt38_pprt", theme="Risques", nom="Zonage réglementaire des PPRT de l'Isère",
            producteur="DDT de l'Isère", url=WFS_DATARA + " (n_zone_reg_pprt_s_038)", licence="Licence Ouverte 2.0",
            format="WFS 2.0, GeoJSON",
            remarque="Le zonage des PPRN (n_zone_reg_pprn_s_038) répond « Unauthorized » le 28/12/2026 : non chargé")
        enregistrer_source(
            cnx, source_id="dgfip_ta", theme="Fiscalité", nom="Taxe d'aménagement, éléments de taxation votés",
            producteur="DGFiP (application DELTA)", url=TA, licence="Licence Ouverte 2.0", format="API JSON",
            remarque="Métropole (SIREN 200040715) et département de l'Isère (SIREN 223800012)")
        cnx.commit()
        with cnx.cursor() as cur:
            cur.execute("SELECT concat_ws(',', round(ST_XMin(e)), round(ST_YMin(e)), round(ST_XMax(e)), round(ST_YMax(e))) "
                        "FROM (SELECT ST_Extent(geom) e FROM ref.commune) s")
            bbox = cur.fetchone()[0]
        DOSSIER.mkdir(parents=True, exist_ok=True)
        with journal(cnx, "georisques_api") as etat:
            communes(cnx)
            etat["lignes"] = 49
        with journal(cnx, "georisques_wfs") as etat:
            couches(cnx, bbox)
            with cnx.cursor() as cur:
                cur.execute("SELECT (SELECT count(*) FROM planif.argile) + (SELECT count(*) FROM planif.sis)")
                etat["lignes"] = cur.fetchone()[0]
        with journal(cnx, "dgfip_ta") as etat:
            etat["lignes"] = taxe(cnx)
