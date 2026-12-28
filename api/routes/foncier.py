"""Espace 3 : prix DVF agrégés, repérage du potentiel foncier, comparaison de secteurs."""
from __future__ import annotations

import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from ..db import ligne, lignes

router = APIRouter(prefix="/foncier", tags=["Foncier"])

Niveau = Literal["metropole", "commune", "typezone", "zone"]
Typologie = Literal["appartement_ancien", "appartement_neuf", "maison", "terrain_a_batir"]
Zone = Literal["U", "AUc", "AUs"]
Critere = Literal["parc", "equipement", "parking", "cimetiere", "inconstructible", "emplacement_reserve",
                  "oap", "paysage", "risque", "patrimoine", "pente_inconnue", "entoure"]

# Libellé d'emprise BD TOPO pour chaque critère d'exclusion, tel que chargé par etl/python/foncier.py.
EMPRISE = {"parc": "parc ou espace public", "equipement": "équipement", "parking": "parking", "cimetiere": "cimetière"}
DRAPEAU = {"emplacement_reserve": "emplacement_reserve", "oap": "oap", "paysage": "paysage", "risque": "risque",
           "patrimoine": "patrimoine", "pente_inconnue": "pente_inconnue", "entoure": "entoure"}

HYPOTHESES = {
    "surface_min": {
        "defaut": 400, "unite": "m²",
        "justification": ("Le Cerema observe que, dans les tissus urbains denses, 65 % des logements sont "
                          "sur une parcelle de moins de 400 m². Sous ce seuil, une parcelle seule porte rarement un projet."),
        "source": "https://datafoncier.cerema.fr/sites/datafoncier/files/inline-files/JNDF%202025_Retour_parcours1.pdf",
    },
    "bati_max": {
        "defaut": 5, "unite": "%",
        "justification": ("Hypothèse UrbaScope. Une parcelle bâtie à moins de 5 % est considérée comme non bâtie : "
                          "le seuil absorbe les abris et annexes. Les gisements du Cerema retirent aussi les parties bâties."),
        "source": "https://urbansimul.cerema.fr/sites/urbansimul/files/fichiers/2024/07/Fiche%20technique%20-%20Gisements_Fonciers_US_web_v2024-1.pdf",
    },
    "pente_max": {
        "defaut": 20, "unite": "%",
        "justification": ("Hypothèse UrbaScope, sans seuil officiel. Pente moyenne de la parcelle, calculée sur le RGE ALTI "
                          "à 5 m. Au-delà, le terrassement renchérit le projet. Le Cerema retire aussi les portions trop pentues."),
        "source": "https://urbansimul.cerema.fr/sites/urbansimul/files/fichiers/2024/07/Fiche%20technique%20-%20Gisements_Fonciers_US_web_v2024-1.pdf",
    },
    "largeur_min": {
        "defaut": 10, "unite": "m",
        "justification": ("Hypothèse UrbaScope. Diamètre du plus grand cercle inscrit dans la parcelle. Sous 10 m, "
                          "une construction tient mal avec les reculs : la parcelle est souvent une bande, un chemin ou un délaissé."),
        "source": "",
    },
    "zones": {
        "defaut": ["U", "AUc"],
        "justification": ("Zones urbaines et à urbaniser ouvertes. Les zones AUs demandent une évolution du PLUi avant "
                          "construction. Les zones A et N sont écartées."),
        "source": "Code de l'urbanisme, articles R151-18 à R151-25 ; standard CNIG, liste TYPEZONE",
    },
}
EXCLUSIONS_DEFAUT: list[Critere] = ["parc", "equipement", "parking", "cimetiere", "inconstructible", "emplacement_reserve", "entoure"]
LIBELLE_CRITERE = {
    "parc": "Parc ou espace public (BD TOPO), plus de la moitié de la parcelle",
    "equipement": "Équipement public ou d'intérêt collectif (BD TOPO), plus de la moitié de la parcelle",
    "parking": "Parking (BD TOPO), plus de la moitié de la parcelle",
    "cimetiere": "Cimetière (BD TOPO), plus de la moitié de la parcelle",
    "inconstructible": "Prescription d'inconstructibilité (EBC 01, 02-01, 07-03) sur plus de la moitié de la parcelle",
    "emplacement_reserve": "Emplacement réservé ou servitude de localisation (05)",
    "oap": "Périmètre d'OAP (18)",
    "paysage": "Patrimoine paysager ou élément écologique (07-02, 07-04, 25)",
    "risque": "Servitude de risque (PM1, PM2, PM3)",
    "patrimoine": "Servitude de patrimoine (AC1, AC2, AC4)",
    "pente_inconnue": "Pente non calculée",
    "entoure": "Parcelle trouée, qui entoure d'autres parcelles (espaces communs d'un ensemble bâti)",
}


class Parametres(BaseModel):
    surface_min: int = Field(HYPOTHESES["surface_min"]["defaut"], ge=150, le=50000)
    bati_max: int = Field(HYPOTHESES["bati_max"]["defaut"], ge=0, le=29)
    pente_max: int = Field(HYPOTHESES["pente_max"]["defaut"], ge=0, le=100)
    largeur_min: int = Field(HYPOTHESES["largeur_min"]["defaut"], ge=0, le=50)
    zones: list[Zone] = Field(default_factory=lambda: list(HYPOTHESES["zones"]["defaut"]), min_length=1)
    exclure: list[Critere] = Field(default_factory=lambda: list(EXCLUSIONS_DEFAUT))


def parametres(surface_min: int = Query(HYPOTHESES["surface_min"]["defaut"], ge=150, le=50000),
               bati_max: int = Query(HYPOTHESES["bati_max"]["defaut"], ge=0, le=29),
               pente_max: int = Query(HYPOTHESES["pente_max"]["defaut"], ge=0, le=100),
               largeur_min: int = Query(HYPOTHESES["largeur_min"]["defaut"], ge=0, le=50),
               zones: list[Zone] = Query(HYPOTHESES["zones"]["defaut"]),
               exclure: list[Critere] = Query(EXCLUSIONS_DEFAUT)) -> Parametres:
    return Parametres(surface_min=surface_min, bati_max=bati_max, pente_max=pente_max, largeur_min=largeur_min,
                      zones=zones, exclure=exclure)


def filtre_potentiel(p: Parametres, alias: str = "c") -> tuple[str, dict]:
    """Clause WHERE du potentiel. Les critères viennent de listes fermées, les valeurs passent en paramètres."""
    clauses = [f"{alias}.surface_m2 >= %(surface_min)s", f"{alias}.bati_pct <= %(bati_max)s",
               f"{alias}.typezone = ANY(%(zones)s)", f"{alias}.largeur_m >= %(largeur_min)s"]
    # Pente inconnue : la parcelle reste candidate, sauf exclusion explicite.
    if p.pente_max < 100:
        clauses.append(f"({alias}.pente_inconnue OR {alias}.pente_pct <= %(pente_max)s)")
    emprises = [EMPRISE[c] for c in p.exclure if c in EMPRISE]
    if emprises:
        clauses.append(f"{alias}.emprise <> ALL(%(emprises)s)")
    if "inconstructible" in p.exclure:
        clauses.append(f"{alias}.inconstructible_pct < 50")
    for critere in p.exclure:
        if critere in DRAPEAU:
            clauses.append(f"NOT {alias}.{DRAPEAU[critere]}")
    params = {"surface_min": p.surface_min, "bati_max": p.bati_max, "pente_max": p.pente_max,
              "largeur_min": p.largeur_min,
              "zones": list(p.zones), "emprises": emprises}
    return " AND ".join(clauses), params


@router.get("/prix", summary="Prix médians DVF par groupe, avec au moins 5 ventes")
def prix(niveau: Niveau = "commune", typologie: Typologie | None = None,
         annee: int | None = Query(None, ge=2014, le=2030), toutes_annees: bool = False,
         code: str | None = Query(None, pattern=r"^[0-9A-Za-z]{1,12}$")) -> dict:
    clauses, params = ["niveau = %(niveau)s"], {"niveau": niveau}
    if typologie:
        clauses.append("typologie = %(typologie)s")
        params["typologie"] = typologie
    if annee is not None:
        clauses.append("annee = %(annee)s")
        params["annee"] = annee
    elif not toutes_annees:
        clauses.append("annee IS NULL")
    if code:
        clauses.append("code = %(code)s")
        params["code"] = code
    rangs = lignes(f"""SELECT niveau, trim(code) AS code, libelle, typologie, annee, nb, prix_m2_median, surface_mediane
                       FROM diffusion.dvf_prix WHERE {' AND '.join(clauses)} ORDER BY code, typologie, annee""", params)
    return {"niveau": niveau, "seuil_ventes": 5, "unite": "€/m²", "groupes": rangs}


@router.get("/prix/bilan", summary="Mutations retenues et écartées, par motif")
def prix_bilan() -> dict:
    periode = ligne("SELECT * FROM diffusion.dvf_periode")
    return {"motifs": lignes("SELECT * FROM diffusion.dvf_bilan ORDER BY typologie, nb DESC"), "periode": periode}


@router.get("/potentiel/hypotheses", summary="Seuils par défaut et leur justification")
def hypotheses() -> dict:
    return {"hypotheses": HYPOTHESES, "exclusions_defaut": EXCLUSIONS_DEFAUT, "criteres": LIBELLE_CRITERE}


@router.get("/potentiel", summary="Parcelles au potentiel à vérifier, par commune")
def potentiel(p: Parametres = Depends(parametres)) -> dict:
    where, params = filtre_potentiel(p)
    communes = lignes(f"""SELECT c.insee, co.nom, count(*)::int AS nb, round(sum(c.surface_m2) / 1e4, 1)::float AS surface_ha
                          FROM diffusion.parcelle_candidate c LEFT JOIN diffusion.commune co ON co.insee = c.insee
                          WHERE {where} GROUP BY c.insee, co.nom ORDER BY nb DESC""", params)
    vigilance = ligne(f"""SELECT count(*) FILTER (WHERE oap)::int AS oap, count(*) FILTER (WHERE paysage)::int AS paysage,
                                 count(*) FILTER (WHERE risque)::int AS risque, count(*) FILTER (WHERE patrimoine)::int AS patrimoine,
                                 count(*) FILTER (WHERE emplacement_reserve)::int AS emplacement_reserve,
                                 count(*) FILTER (WHERE entoure)::int AS entoure,
                                 count(*) FILTER (WHERE pente_inconnue)::int AS pente_inconnue
                          FROM diffusion.parcelle_candidate c WHERE {where}""", params)
    return {"parametres": p.model_dump(), "total": {"nb": sum(c["nb"] for c in communes),
                                                     "surface_ha": round(sum(c["surface_ha"] for c in communes), 1)},
            "communes": communes, "vigilance": vigilance,
            "avertissement": "Potentiel à vérifier : repérage automatique, sans visite ni lecture du règlement de zone."}


@router.get("/potentiel/parcelles", summary="Parcelles retenues d'une commune, en GeoJSON EPSG:4326")
def potentiel_parcelles(insee: str = Query(..., pattern=r"^(?:[0-9]{2}|2[AB])[0-9]{3}$"),
                        p: Parametres = Depends(parametres)) -> dict:
    where, params = filtre_potentiel(p)
    params["insee"] = insee
    rangs = lignes(f"""SELECT c.idu, c.surface_m2, c.bati_pct, c.pente_pct, c.pente_inconnue, c.largeur_m, c.entoure, c.typezone, c.zone_libelle,
                              c.oap, c.paysage, c.risque, c.patrimoine, c.emplacement_reserve,
                              ST_AsGeoJSON(ST_Transform(c.geom, 4326), 6)::json AS geometry
                       FROM diffusion.parcelle_candidate_l93 c WHERE c.insee = %(insee)s AND {where}
                       ORDER BY c.surface_m2 DESC LIMIT 10000""", params)
    return {"type": "FeatureCollection",
            "features": [{"type": "Feature", "id": r.pop("idu"), "geometry": r.pop("geometry"), "properties": r} for r in rangs]}


class Secteur(BaseModel):
    nom: str = Field(..., min_length=1, max_length=40)
    geometrie: dict

    @field_validator("geometrie")
    @classmethod
    def polygone(cls, g: dict) -> dict:
        if g.get("type") != "Polygon" or not isinstance(g.get("coordinates"), list):
            raise ValueError("géométrie Polygon attendue, en EPSG:4326")
        anneau = g["coordinates"][0] if g["coordinates"] else []
        if not 4 <= len(anneau) <= 2000:
            raise ValueError("le contour doit compter entre 4 et 2 000 sommets")
        for point in anneau:
            if (not isinstance(point, list) or len(point) < 2 or not all(isinstance(v, (int, float)) for v in point[:2])
                    or not (4.5 <= point[0] <= 6.5 and 44.5 <= point[1] <= 45.8)):
                raise ValueError("coordonnées hors de la région grenobloise")
        return g


class DemandeSecteurs(BaseModel):
    secteurs: list[Secteur] = Field(..., min_length=1, max_length=2)
    parametres: Parametres = Field(default_factory=Parametres)


@router.post("/secteurs", summary="Comparer deux secteurs dessinés")
def secteurs(demande: DemandeSecteurs) -> dict:
    where, params = filtre_potentiel(demande.parametres)
    resultats = []
    for s in demande.secteurs:
        g = {"g": json.dumps(s.geometrie)}
        forme = ligne("""SELECT ST_IsValid(g) AS valide, ST_Area(ST_Transform(g, 2154)) AS surface
                         FROM (SELECT ST_SetSRID(ST_GeomFromGeoJSON(%(g)s), 4326) AS g) x""", g)
        if not forme["valide"]:
            raise HTTPException(422, f"Secteur « {s.nom} » : contour invalide (il se recoupe).")
        # Bornes : un secteur trop petit isolerait quelques ventes, un secteur trop grand ralentirait la base.
        if not 1e4 <= forme["surface"] <= 1e8:
            raise HTTPException(422, f"Secteur « {s.nom} » : surface hors de 1 ha à 100 km².")
        geom = "ST_SetSRID(ST_GeomFromGeoJSON(%(g)s), 4326)"
        potentiel = ligne(f"""SELECT count(*)::int AS nb, coalesce(round(sum(c.surface_m2) / 1e4, 2), 0)::float AS surface_ha
                              FROM diffusion.parcelle_candidate c
                              WHERE ST_Intersects(ST_PointOnSurface(c.geom), ST_Transform({geom}, 3857)) AND {where}""",
                          {**params, **g})
        resultats.append({
            "nom": s.nom,
            "surface_ha": round(forme["surface"] / 1e4, 1),
            "zonage": lignes(f"SELECT * FROM diffusion.secteur_zonage({geom}) ORDER BY typezone", g),
            "bati": ligne(f"SELECT * FROM diffusion.secteur_bati({geom})", g),
            "potentiel": potentiel,
            "prix": lignes(f"SELECT * FROM diffusion.dvf_secteur({geom}) ORDER BY typologie", g),
        })
    return {"secteurs": resultats, "parametres": demande.parametres.model_dump(), "seuil_ventes": 5,
            "periode_dvf": "2021 à 2025",
            "avertissement": "Prix médians des mutations retenues. Un groupe de moins de 5 ventes n'est pas affiché."}
