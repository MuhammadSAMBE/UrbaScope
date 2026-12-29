"""Espace 1 : explorateur du PLUi (communes, recherche, légende, fiche parcelle)."""
from __future__ import annotations

import json
import re

from fastapi import APIRouter, HTTPException, Path, Query
from pydantic import BaseModel

from ..db import ligne, lignes

router = APIRouter(tags=["Explorateur PLUi"])

MENTION = ("Document d'information sans valeur juridique. "
           "Seul le document approuvé par la collectivité fait foi.")
IDU = re.compile(r"^\d{5}[0-9A-Z]{3}[0-9A-Z]{2}\d{4}$")
# « AB 12 », « Grenoble AB 12 », « 38185 0A 125 » : section de 1 ou 2 caractères puis numéro.
REF_CADASTRE = re.compile(r"^(?P<commune>.*?)\s*\b(?P<section>[0-9]?[A-Z]{1,2}|[0-9]{1,2}[A-Z])\s*0*(?P<numero>\d{1,4})$")


class ResultatRecherche(BaseModel):
    type: str
    libelle: str
    code: str
    bbox: list[float]


@router.get("/communes", summary="Les 49 communes couvertes par le PLUi")
def communes() -> list[dict]:
    return lignes("""SELECT insee, nom, pilote,
                            ARRAY[ST_XMin(b), ST_YMin(b), ST_XMax(b), ST_YMax(b)] AS bbox
                     FROM (SELECT insee, nom, pilote, Box2D(ST_Transform(geom, 4326)) b FROM diffusion.commune) c
                     ORDER BY nom""")


@router.get("/recherche", response_model=list[ResultatRecherche],
            summary="Recherche une commune ou une référence cadastrale",
            description="Les adresses sont cherchées par l'interface auprès du géocodeur public de la Géoplateforme.")
def recherche(q: str = Query(..., min_length=2, max_length=80)) -> list[dict]:
    texte = " ".join(q.upper().split())
    resultats: list[dict] = []
    if IDU.match(texte.replace(" ", "")):
        resultats += _parcelles("idu = %(idu)s", {"idu": texte.replace(" ", "")})
    m = REF_CADASTRE.match(texte)
    if m and not resultats:
        filtre = "upper(section) = %(s)s AND numero::int = %(n)s"
        params: dict = {"s": m["section"].lstrip("0") or m["section"], "n": int(m["numero"])}
        commune = m["commune"].strip()
        if commune:
            filtre += """ AND insee IN (SELECT insee FROM diffusion.commune
                                        WHERE insee = %(c)s OR unaccent(lower(nom)) LIKE unaccent(lower(%(cl)s)))"""
            params |= {"c": commune, "cl": commune + "%"}
        resultats += _parcelles(filtre, params)
    resultats += [
        {"type": "commune", "libelle": r["nom"], "code": r["insee"], "bbox": r["bbox"]}
        for r in lignes("""SELECT insee, nom, ARRAY[ST_XMin(b), ST_YMin(b), ST_XMax(b), ST_YMax(b)] AS bbox
                           FROM (SELECT insee, nom, Box2D(ST_Transform(geom, 4326)) b FROM diffusion.commune
                                 WHERE unaccent(lower(nom)) %% unaccent(lower(%(q)s))
                                    OR unaccent(lower(nom)) LIKE unaccent(lower(%(p)s))) c
                           ORDER BY similarity(unaccent(lower(nom)), unaccent(lower(%(q)s))) DESC LIMIT 5""",
                        {"q": q, "p": q + "%"})
    ]
    return resultats[:15]


def _parcelles(filtre: str, params: dict) -> list[dict]:
    rows = lignes(f"""SELECT p.idu, p.section, p.numero, c.nom,
                             ARRAY[ST_XMin(b), ST_YMin(b), ST_XMax(b), ST_YMax(b)] AS bbox
                      FROM (SELECT idu, insee, section, numero, Box2D(ST_Transform(geom, 4326)) b
                            FROM diffusion.parcelle_l93 WHERE {filtre} LIMIT 10) p
                      JOIN diffusion.commune c USING (insee)""", params)
    return [{"type": "parcelle", "libelle": f"{r['nom']}, section {r['section']}, n° {r['numero']}",
             "code": r["idu"], "bbox": r["bbox"]} for r in rows]


@router.get("/parcelles/au-point", summary="Parcelle sous un point (lon, lat en EPSG:4326)")
def parcelle_au_point(lon: float = Query(..., ge=4.5, le=7.0), lat: float = Query(..., ge=44.5, le=46.0)) -> dict:
    r = ligne("""SELECT idu FROM diffusion.parcelle_l93
                 WHERE ST_Intersects(geom, ST_Transform(ST_SetSRID(ST_MakePoint(%s, %s), 4326), 2154)) LIMIT 1""",
              (lon, lat))
    if not r:
        raise HTTPException(404, "Aucune parcelle à cet endroit.")
    return r


@router.get("/parcelles/{idu}/fiche", summary="Fiche PLUi d'une parcelle")
def fiche(idu: str = Path(..., pattern=r"^\d{5}[0-9A-Z]{3}[0-9A-Z]{2}\d{4}$")) -> dict:
    p = ligne("""SELECT p.idu, p.insee, c.nom AS commune, p.prefixe, p.section, p.numero, p.contenance,
                        round(ST_Area(p.geom))::int AS surface_sig_m2, p.maj,
                        ST_AsGeoJSON(ST_Transform(p.geom, 4326), 6) AS geojson,
                        ARRAY[ST_XMin(b), ST_YMin(b), ST_XMax(b), ST_YMax(b)] AS bbox
                 FROM diffusion.parcelle_l93 p JOIN diffusion.commune c USING (insee),
                      LATERAL (SELECT Box2D(ST_Transform(p.geom, 4326)) b) bb
                 WHERE p.idu = %s""", (idu,))
    if not p:
        raise HTTPException(404, "Parcelle inconnue.")
    zones = lignes("""SELECT libelle, libelong, typezone, urlfic, round(surface_m2)::int AS surface_m2,
                             round(part::numeric, 4) AS part
                      FROM diffusion.parcelle_zone WHERE idu = %s ORDER BY part DESC""", (idu,))
    # Seuil de 1 m² pour les surfaces : en dessous, il s'agit d'un contact de limite.
    prescriptions = lignes("""
        SELECT x.geom_type, x.libelle, x.txt, x.typepsc, x.stypepsc, x.urlfic,
               coalesce(c.libelle, 'Code absent du standard') AS libelle_cnig,
               CASE WHEN x.geom_type = 's' THEN round(ST_Area(ST_Intersection(x.geom, p.geom)))::int END AS surface_m2
        FROM diffusion.parcelle_l93 p
        JOIN diffusion.prescription_l93 x ON ST_Intersects(x.geom, p.geom)
        LEFT JOIN ref.cnig_code c ON c.standard = '2024-2025-06' AND c.liste = 'typepsc'
                                 AND c.code = x.typepsc AND c.sous_code = x.stypepsc
        WHERE p.idu = %s
          AND (x.geom_type <> 's' OR ST_Area(ST_Intersection(x.geom, p.geom)) >= 1)
          AND (x.geom_type <> 'l' OR ST_Length(ST_Intersection(x.geom, p.geom)) >= 0.5)
        ORDER BY x.typepsc, x.stypepsc, x.libelle""", (idu,))
    servitudes = lignes("""SELECT DISTINCT categorie, nomsuplitt, typeass FROM diffusion.parcelle_servitude
                            WHERE idu = %s ORDER BY categorie, nomsuplitt""", (idu,))
    doc = ligne("SELECT idurba, datappro, nomproc, nomreg, urlreg, nomplan, urlplan, siteweb FROM diffusion.doc_urba LIMIT 1")
    sources = lignes("""SELECT source_id, nom, producteur, licence, version, date_version, date_telechargement
                        FROM ref.source WHERE source_id IN ('gpu_plui', 'gpu_sup', 'etalab_cadastre')""")
    p["geometrie"] = json.loads(p.pop("geojson"))
    return {"parcelle": p, "zones": zones, "prescriptions": prescriptions, "servitudes": servitudes,
            "document": doc, "sources": sources, "mention": MENTION}


@router.get("/plui/legende", summary="Zones et prescriptions présentes, avec effectifs")
def legende() -> dict:
    zones = lignes("""SELECT typezone, libelle, min(libelong) AS libelong, count(*) AS nb,
                             round(sum(surface_m2) / 10000.0, 1) AS surface_ha
                      FROM diffusion.zone_urba GROUP BY typezone, libelle ORDER BY typezone, libelle""")
    psc = lignes("""SELECT geom_type, typepsc, stypepsc, coalesce(c.libelle, 'Code absent du standard') AS libelle_cnig, count(*) AS nb
                    FROM diffusion.prescription_l93 x
                    LEFT JOIN ref.cnig_code c ON c.standard = '2024-2025-06' AND c.liste = 'typepsc'
                                             AND c.code = x.typepsc AND c.sous_code = x.stypepsc
                    GROUP BY 1, 2, 3, 4 ORDER BY 2, 3, 1""")
    sup = lignes("SELECT categorie, count(*) AS nb FROM diffusion.servitude GROUP BY 1 ORDER BY 1")
    return {"zones": zones, "prescriptions": psc, "servitudes": sup}


@router.get("/chiffres", summary="Chiffres clés de l'accueil, recalculés depuis la base")
def chiffres_cles() -> dict:
    return ligne("SELECT * FROM diffusion.chiffres_cles")


@router.get("/sources", summary="Sources chargées, avec licence et dates")
def sources() -> list[dict]:
    return lignes("SELECT * FROM ref.source ORDER BY theme, nom")
