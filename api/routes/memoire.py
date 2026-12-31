"""Mémoire du PLUi : versions déposées depuis 2020, zones changées entre deux dates, histoire d'une parcelle.

Les réponses ont la forme des fichiers de la démo : l'interface lit l'une ou l'autre sans différence.
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Path

from ..db import ligne, lignes

router = APIRouter(prefix="/memoire", tags=["Mémoire du PLUi"])

VERSION = r"^\d{8}$"
IDU = r"^\d{5}[0-9A-Z]{3}[0-9A-Z]{2}\d{4}$"
METHODE = ("Zones changées : libellé de zone différent entre les deux versions, morceaux de plus de 50 m², "
           "bandes de moins de 2 m de large écartées. Une parcelle est touchée si plus de 5 % de sa surface change. "
           "Hauteur et emprise sont lues dans le règlement écrit en vigueur, seul publié.")


@router.get("/versions", summary="Versions du PLUi déposées sur le Géoportail de l'urbanisme, avec leurs procédures")
def versions() -> list[dict]:
    return lignes("SELECT * FROM diffusion.memoire_version ORDER BY version")


@router.get("/regles", summary="Hauteur et emprise au sol maximales de chaque libellé de zone, avec la page du règlement")
def regles() -> list[dict]:
    return lignes("SELECT * FROM diffusion.memoire_regle ORDER BY libelle")


def paire(avant: str, apres: str) -> dict:
    """Bilan et morceaux changés d'une paire. Partagé avec l'export de la démo."""
    if avant >= apres:
        raise HTTPException(422, "La date de départ doit précéder la date d'arrivée.")
    connues = {r["version"] for r in lignes("SELECT version FROM diffusion.memoire_version")}
    if avant not in connues or apres not in connues:
        raise HTTPException(404, "Version inconnue.")
    morceaux = lignes("""SELECT id, lib_avant, lib_apres, type_avant, type_apres, classe, nouveau, insee, surface_m2, geometrie
                         FROM diffusion.memoire_changement WHERE avant = %s AND apres = %s ORDER BY surface_m2 DESC""",
                      (avant, apres))
    total = ligne("""SELECT coalesce(round((sum(surface_m2) / 1e4)::numeric, 1), 0)::float AS surface_ha,
                            (SELECT count(*) FROM diffusion.memoire_parcelle
                             WHERE avant = %(a)s AND apres = %(b)s AND part > 0.05)::int AS parcelles,
                            count(DISTINCT insee)::int AS nb_communes
                     FROM diffusion.memoire_changement WHERE avant = %(a)s AND apres = %(b)s""", {"a": avant, "b": apres})
    return {
        "avant": avant, "apres": apres, **total, "methode": METHODE,
        "classes": lignes("""SELECT classe, surface_ha, morceaux, parcelles FROM diffusion.memoire_paire_classe
                             WHERE avant = %s AND apres = %s ORDER BY surface_ha DESC""", (avant, apres)),
        "communes": lignes("""SELECT insee, nom, surface_ha, parcelles FROM diffusion.memoire_paire_commune
                              WHERE avant = %s AND apres = %s ORDER BY surface_ha DESC, nom""", (avant, apres)),
        "morceaux": {"type": "FeatureCollection", "features": [
            {"type": "Feature", "id": m["id"], "geometry": m.pop("geometrie"), "properties": m} for m in morceaux]},
    }


@router.get("/paires/{avant}/{apres}", summary="Zones changées entre deux versions, classées, et bilan par commune")
def route_paire(avant: str = Path(..., pattern=VERSION), apres: str = Path(..., pattern=VERSION)) -> dict:
    return paire(avant, apres)


def histoire(idu: str) -> dict:
    """Zones de la parcelle à chaque version. Sans ligne : aucun changement de zone retenu sur la parcelle."""
    return {
        "idu": idu,
        "versions": lignes("SELECT version, zones, types FROM diffusion.parcelle_memoire WHERE idu = %s ORDER BY version",
                           (idu,)),
        "changements": lignes("""SELECT m.avant, m.apres, round(m.part::numeric, 3)::float AS part, m.classe
                                 FROM diffusion.memoire_parcelle m
                                 JOIN diffusion.memoire_version v ON v.precedente = m.avant AND v.version = m.apres
                                 WHERE m.idu = %s AND m.part >= 0.005 ORDER BY m.avant""", (idu,)),
    }


@router.get("/parcelles/{idu}", summary="Histoire du zonage d'une parcelle, version par version")
def route_histoire(idu: str = Path(..., pattern=IDU)) -> dict:
    return histoire(idu)
