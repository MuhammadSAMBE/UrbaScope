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


CONTROLE = ("Contrôle CNIG de chaque version avec les seules règles valables pour toutes : les archives suivent la v2017d, "
            "le contrôle la v2024 rev. 2025-06. Une anomalie corrigée est absente de la version suivante : "
            "l'objet a pu être corrigé, retracé ou supprimé.")


@router.get("/controle", summary="Contrôle CNIG des versions : anomalies apparues, corrigées et restantes, par règle")
def controle() -> dict:
    return {"methode": CONTROLE,
            "regles": lignes("SELECT * FROM diffusion.memoire_controle_regle ORDER BY gardee DESC, code"),
            "lignes": lignes("SELECT * FROM diffusion.memoire_controle ORDER BY version, regle")}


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


ANNONCE = ("Points de la notice du projet de modification n°3, soumis à enquête publique, relus à la main pour trois "
           "communes pilotes, puis comparés aux zones changées du 11/07/2025 au 26/09/2025, par commune et couple de "
           "libellés. Le projet a pu changer après l'enquête. Un écart est à expliquer : il ne signale pas une faute.")


@router.get("/annonce", summary="Modification n°3 : changements de zone annoncés par la notice et constatés dans les versions")
def annonce() -> dict:
    return {"avant": "20250711", "apres": "20250926", "methode": ANNONCE,
            "notice": "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM_Projet_Modification3/",
            "communes": lignes("SELECT * FROM diffusion.memoire_annonce_commune ORDER BY nom"),
            "lignes": lignes("SELECT * FROM diffusion.memoire_annonce ORDER BY nom, statut, point NULLS LAST, surface_m2 DESC")}


APRES = ("Parcelles changées à plus de 5 %, et voisines à moins de 300 m, de même type de zone au départ, sans aucun "
         "changement. Fenêtres de même durée avant et après la date de la procédure, au plus deux ans. Sitadel : "
         "autorisations de logements et de locaux localisées à la parcelle. DVF : ventes retenues par UrbaScope, prix "
         "médian seulement à partir de 5 ventes. Ce sont des effectifs : ils ne prouvent pas un effet du zonage.")


@router.get("/apres", summary="Et après : autorisations Sitadel et ventes DVF avant et après chaque procédure, changées et voisines")
def apres() -> dict:
    return {"methode": APRES,
            "sitadel_parcelle_pct": ligne("SELECT part_parcelle_pct FROM diffusion.memoire_apres_sitadel")["part_parcelle_pct"],
            "passages": lignes("SELECT * FROM diffusion.memoire_apres_passage ORDER BY version"),
            "lignes": lignes("SELECT * FROM diffusion.memoire_apres ORDER BY version, classe, groupe")}
