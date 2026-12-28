"""Espace 2 : contrôle CNIG, export des anomalies et migration vers la v2024 rev. 2025-06."""
from __future__ import annotations

import csv
import io
import tempfile
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response, StreamingResponse

from ..db import ligne, lignes

router = APIRouter(prefix="/controle", tags=["Contrôle CNIG"])

STANDARD = {
    "nom": "Standard CNIG PLU v2024 rev. 2025-06",
    "date": "2025-06-24",
    "url": "https://cnig.gouv.fr/IMG/pdf/252212_standard_cnig_plu_v2024_rev2025-06.pdf",
}
JEUX = {
    "plui": "PLUi de Grenoble-Alpes Métropole, version du 15/09/2026 diffusée par le GPU",
    "migration": "Même PLUi après migration vers la v2024 rev. 2025-06",
    "test_erreurs": "Jeu de test fictif : une erreur volontaire par règle",
}
Jeu = Literal["plui", "migration", "test_erreurs"]
Gravite = Literal["bloquant", "majeur", "mineur", "information"]


def _filtre(jeu: str, regle: str | None, gravite: str | None, insee: str | None, couche: str | None) -> tuple[str, dict]:
    """Clause WHERE paramétrée : les valeurs ne sont jamais concaténées."""
    clauses, params = ["jeu = %(jeu)s"], {"jeu": jeu}
    if regle:
        clauses.append("regle = %(regle)s")
        params["regle"] = regle
    if gravite:
        clauses.append("gravite = %(gravite)s")
        params["gravite"] = gravite
    if insee:
        clauses.append("insee = %(insee)s")
        params["insee"] = insee
    if couche:
        clauses.append("couche = %(couche)s")
        params["couche"] = couche
    return " AND ".join(clauses), params


FiltreRegle = Query(None, pattern=r"^[A-Z][0-9]{2}$")
FiltreInsee = Query(None, pattern=r"^(?:[0-9]{2}|2[AB])[0-9]{3}$")
FiltreCouche = Query(None, pattern=r"^[A-Z_]{3,20}$")


@router.get("/jeux", summary="Jeux contrôlés et date du dernier contrôle")
def jeux() -> list[dict]:
    resultats = lignes("""SELECT jeu, sum(nb)::bigint AS anomalies, max(controle) AS controle
                          FROM diffusion.controle_bilan GROUP BY jeu""")
    return [{**r, "libelle": JEUX.get(r["jeu"], r["jeu"])} for r in resultats if r["jeu"] in JEUX]


@router.get("/regles", summary="Catalogue des règles, avec la page du standard")
def regles() -> dict:
    return {"standard": STANDARD, "regles": lignes("SELECT * FROM diffusion.regle ORDER BY code")}


@router.get("/bilan", summary="Nombre d'anomalies par règle et par couche")
def bilan(jeu: Jeu = "plui") -> dict:
    lignes_bilan = lignes("SELECT * FROM diffusion.controle_bilan WHERE jeu = %s ORDER BY regle, couche", (jeu,))
    communes = lignes("""SELECT a.insee, c.nom, count(*) AS nb FROM diffusion.anomalie_l93 a
                         LEFT JOIN diffusion.commune c ON c.insee = a.insee
                         WHERE a.jeu = %s AND a.insee IS NOT NULL GROUP BY a.insee, c.nom ORDER BY nb DESC""", (jeu,))
    return {"jeu": jeu, "libelle": JEUX[jeu], "standard": STANDARD, "bilan": lignes_bilan, "communes": communes}


@router.get("/anomalies", summary="Liste filtrée des anomalies, par page")
def anomalies(jeu: Jeu = "plui", regle: str | None = FiltreRegle, gravite: Gravite | None = None,
              insee: str | None = FiltreInsee, couche: str | None = FiltreCouche,
              limite: int = Query(100, ge=1, le=500), decalage: int = Query(0, ge=0)) -> dict:
    where, params = _filtre(jeu, regle, gravite, insee, couche)
    total = ligne(f"SELECT count(*) AS n FROM diffusion.anomalie_l93 WHERE {where}", params)["n"]
    params |= {"limite": limite, "decalage": decalage}
    rangs = lignes(f"""SELECT id, regle, gravite, couche, gid, valeur, message, insee, commune,
                              CASE WHEN geom IS NULL THEN NULL ELSE
                                   (SELECT ARRAY[ST_XMin(b), ST_YMin(b), ST_XMax(b), ST_YMax(b)]
                                    FROM Box2D(ST_Transform(geom, 4326)) b) END AS bbox
                       FROM diffusion.anomalie_l93 WHERE {where}
                       ORDER BY CASE gravite WHEN 'bloquant' THEN 1 WHEN 'majeur' THEN 2 WHEN 'mineur' THEN 3 ELSE 4 END,
                                regle, id
                       LIMIT %(limite)s OFFSET %(decalage)s""", params)
    return {"total": total, "anomalies": rangs}


@router.get("/anomalies/{ident}", summary="Une anomalie avec sa géométrie en GeoJSON (EPSG:4326)")
def anomalie(ident: int) -> dict:
    r = ligne("""SELECT id, jeu, regle, gravite, libelle_regle, page_standard, couche, gid, valeur, message, insee, commune,
                        ST_AsGeoJSON(ST_Transform(geom, 4326), 6)::json AS geometrie
                 FROM diffusion.anomalie_l93 WHERE id = %s""", (ident,))
    if not r:
        raise HTTPException(404, "Anomalie inconnue")
    return r


COLONNES_EXPORT = ["id", "jeu", "regle", "gravite", "famille", "libelle_regle", "page_standard", "couche", "gid",
                   "valeur", "message", "insee", "commune"]


@router.get("/export.csv", summary="Export CSV des anomalies filtrées (séparateur point-virgule)")
def export_csv(jeu: Jeu = "plui", regle: str | None = FiltreRegle, gravite: Gravite | None = None,
               insee: str | None = FiltreInsee, couche: str | None = FiltreCouche) -> StreamingResponse:
    where, params = _filtre(jeu, regle, gravite, insee, couche)
    rangs = lignes(f"""SELECT {', '.join(COLONNES_EXPORT)},
                              round(ST_X(ST_PointOnSurface(ST_MakeValid(geom)))::numeric, 2) AS x_l93,
                              round(ST_Y(ST_PointOnSurface(ST_MakeValid(geom)))::numeric, 2) AS y_l93
                       FROM diffusion.anomalie_l93 WHERE {where} ORDER BY regle, id""", params)
    tampon = io.StringIO()
    # BOM UTF-8 : le tableur ouvre les accents correctement.
    tampon.write("\ufeff")
    w = csv.DictWriter(tampon, fieldnames=COLONNES_EXPORT + ["x_l93", "y_l93"], delimiter=";")
    w.writeheader()
    w.writerows(rangs)
    return StreamingResponse(iter([tampon.getvalue()]), media_type="text/csv; charset=utf-8",
                             headers={"Content-Disposition": f'attachment; filename="anomalies_{jeu}.csv"'})


@router.get("/export.gpkg", summary="Export GeoPackage des anomalies filtrées (EPSG:2154)")
def export_gpkg(jeu: Jeu = "plui", regle: str | None = FiltreRegle, gravite: Gravite | None = None,
                insee: str | None = FiltreInsee, couche: str | None = FiltreCouche) -> Response:
    from osgeo import ogr, osr
    ogr.UseExceptions()
    where, params = _filtre(jeu, regle, gravite, insee, couche)
    rangs = lignes(f"""SELECT {', '.join(COLONNES_EXPORT)}, ST_AsBinary(geom) AS wkb, GeometryType(geom) AS type
                       FROM diffusion.anomalie_l93 WHERE {where} ORDER BY regle, id""", params)
    srs = osr.SpatialReference()
    srs.ImportFromEPSG(2154)
    with tempfile.TemporaryDirectory() as dossier:
        chemin = Path(dossier) / f"anomalies_{jeu}.gpkg"
        ds = ogr.GetDriverByName("GPKG").CreateDataSource(str(chemin))
        # Une couche par famille de géométrie : un GeoPackage n'accepte qu'un type par couche.
        couches = {}
        for nom, type_ogr in (("surface", ogr.wkbMultiPolygon), ("ligne", ogr.wkbMultiLineString),
                              ("point", ogr.wkbMultiPoint), ("sans_geometrie", ogr.wkbNone)):
            c = ds.CreateLayer(f"anomalie_{nom}", srs if type_ogr != ogr.wkbNone else None, type_ogr)
            for col in COLONNES_EXPORT:
                c.CreateField(ogr.FieldDefn(col, ogr.OFTInteger64 if col in ("id", "gid", "page_standard") else ogr.OFTString))
            couches[nom] = c
        for r in rangs:
            t = (r["type"] or "").upper()
            nom = "surface" if "POLYGON" in t else "ligne" if "LINE" in t else "point" if "POINT" in t else "sans_geometrie"
            c = couches[nom]
            f = ogr.Feature(c.GetLayerDefn())
            for col in COLONNES_EXPORT:
                if r[col] is not None:
                    f.SetField(col, r[col])
            if nom != "sans_geometrie":
                g = ogr.CreateGeometryFromWkb(bytes(r["wkb"]))
                f.SetGeometry(ogr.ForceTo(g, c.GetGeomType()))
            c.CreateFeature(f)
        ds = None
        contenu = chemin.read_bytes()
    return Response(contenu, media_type="application/geopackage+sqlite3",
                    headers={"Content-Disposition": f'attachment; filename="anomalies_{jeu}.gpkg"'})


@router.get("/migration", summary="Table de correspondance, bilan et comparaison avant et après migration")
def migration() -> dict:
    return {
        "standard_cible": STANDARD,
        "regles": lignes("SELECT * FROM diffusion.migration_regle ORDER BY code"),
        "bilan": lignes("SELECT * FROM diffusion.migration_bilan WHERE cible = 'migration_v2024' ORDER BY regle"),
        "comparaison": lignes("SELECT * FROM diffusion.migration_comparaison ORDER BY regle"),
    }


@router.get("/migration/journal", summary="Journal de migration, objet par objet")
def journal(regle: str | None = Query(None, pattern=r"^M[0-9]{2}$"), limite: int = Query(100, ge=1, le=500),
            decalage: int = Query(0, ge=0)) -> dict:
    where, params = "cible = 'migration_v2024'", {"limite": limite, "decalage": decalage}
    if regle:
        where += " AND regle = %(regle)s"
        params["regle"] = regle
    total = ligne(f"SELECT count(*) AS n FROM diffusion.migration_journal WHERE {where}", params)["n"]
    rangs = lignes(f"""SELECT * FROM diffusion.migration_journal WHERE {where}
                       ORDER BY regle, couche, gid LIMIT %(limite)s OFFSET %(decalage)s""", params)
    return {"total": total, "journal": rangs}
