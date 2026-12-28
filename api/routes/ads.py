"""Espace 4 : autorisations Sitadel agrégées, dossiers d'instruction fictifs, fiche de renseignements."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, HTTPException, Path, Query

from ..db import ligne, lignes
from .plui import fiche

router = APIRouter(prefix="/ads", tags=["Droit des sols"])

AVERTISSEMENT_FICTIF = ("Dossiers fictifs, générés pour la démonstration. Aucun dossier, aucun demandeur n'est réel. "
                        "Seule la parcelle support existe.")
Fichier = Literal["logements", "locaux", "amenager", "demolir"]
Statut = Literal["incomplet", "en instruction", "en consultation", "décidé"]
TypeDau = Literal["PCMI", "PC", "DP", "PA", "PD"]
Insee = Query(None, pattern=r"^(?:[0-9]{2}|2[AB])[0-9]{3}$")

# Délais de droit commun (code de l'urbanisme, R423-23) et majoration d'un mois en abords de monument
# historique ou en site patrimonial remarquable (R423-24).
DELAIS = {
    "DP": {"mois": 1, "libelle": "Déclaration préalable"},
    "PCMI": {"mois": 2, "libelle": "Permis de construire une maison individuelle"},
    "PD": {"mois": 2, "libelle": "Permis de démolir"},
    "PC": {"mois": 3, "libelle": "Permis de construire, autres cas"},
    "PA": {"mois": 3, "libelle": "Permis d'aménager"},
}
MAJORATION = {"ac1", "ac4"}

# Alertes d'instruction par catégorie de servitude d'utilité publique.
ALERTES_SUP = {
    "ac1": "Abords d'un monument historique : avis de l'architecte des Bâtiments de France. Délai majoré d'un mois (R423-24).",
    "ac2": "Site inscrit ou classé : consultation de l'architecte des Bâtiments de France.",
    "ac3": "Réserve naturelle : la réglementation de la réserve s'applique.",
    "ac4": "Site patrimonial remarquable : avis de l'architecte des Bâtiments de France. Délai majoré d'un mois (R423-24).",
    "a4": "Cours d'eau non domanial : servitude de passage sur les berges.",
    "i4": "Ligne électrique : consulter le gestionnaire du réseau.",
    "pm1": "Plan de prévention des risques naturels : son règlement s'ajoute à celui du PLUi.",
    "pm2": "Servitude autour d'une installation classée.",
    "pm3": "Plan de prévention des risques technologiques : son règlement s'ajoute à celui du PLUi.",
    "t1": "Voie ferrée : consulter le gestionnaire du réseau ferré.",
}
# Alertes par code de prescription du PLUi (code CNIG TYPEPSC, sous-code facultatif).
ALERTES_PSC = [
    ("01", None, "Espace boisé classé : changement d'affectation du sol interdit (L113-2)."),
    ("02", "01", "Secteur où la construction est interdite pour des raisons de risque ou d'environnement."),
    ("02", "02", "Secteur à conditions spéciales de constructibilité : lire la règle associée."),
    ("05", None, "Emplacement réservé : terrain destiné à une voie, un équipement, un espace vert ou un programme de logements fixé par le PLUi."),
    ("07", None, "Élément de patrimoine ou de paysage protégé : travaux encadrés par le règlement."),
    ("18", None, "Périmètre d'OAP : le projet doit être compatible avec l'orientation."),
]


@router.get("/sitadel/precision", summary="Précision de localisation des autorisations Sitadel")
def sitadel_precision() -> dict:
    par_annee = lignes("""SELECT annee, sum(nb)::int AS nb FROM diffusion.sitadel_commune GROUP BY annee ORDER BY annee""")
    return {"precision": lignes("SELECT * FROM diffusion.sitadel_precision ORDER BY fichier, precision"), "annees": par_annee}


@router.get("/sitadel/communes", summary="Autorisations par commune et par année")
def sitadel_communes(fichier: Fichier = "logements", insee: str | None = Insee) -> list[dict]:
    clauses, params = ["fichier = %(fichier)s"], {"fichier": fichier}
    if insee:
        clauses.append("insee = %(insee)s")
        params["insee"] = insee
    return lignes(f"""SELECT s.insee, c.nom, s.annee, sum(s.nb)::int AS nb, sum(s.nb_annule)::int AS nb_annule,
                             sum(s.nb_commence)::int AS nb_commence, sum(s.nb_lgt)::int AS nb_lgt,
                             sum(s.nb_lgt_ind)::int AS nb_lgt_ind, sum(s.nb_lgt_col)::int AS nb_lgt_col,
                             sum(s.surf_loc)::int AS surf_loc
                      FROM diffusion.sitadel_commune s LEFT JOIN diffusion.commune c USING (insee)
                      WHERE {' AND '.join(clauses)} GROUP BY s.insee, c.nom, s.annee ORDER BY s.insee, s.annee""", params)


@router.get("/dossiers", summary="Dossiers d'instruction fictifs, filtrés")
def dossiers(statut: Statut | None = None, type_dau: TypeDau | None = None, insee: str | None = Insee,
             alerte: bool = False) -> dict:
    clauses, params = ["true"], {}
    if statut:
        clauses.append("statut = %(statut)s")
        params["statut"] = statut
    if type_dau:
        clauses.append("type_dau = %(type_dau)s")
        params["type_dau"] = type_dau
    if insee:
        clauses.append("insee = %(insee)s")
        params["insee"] = insee
    if alerte:
        # Alerte : dossier en cours dont la date limite tombe dans les 15 jours ou est passée.
        clauses.append("jours_restants <= 15")
    rangs = lignes(f"""SELECT id, numero, type_dau, idu, insee, commune, objet, date_depot, date_limite, statut, decision,
                              jours_restants, motif_majoration, ST_X(geom) AS lon, ST_Y(geom) AS lat
                       FROM diffusion.ads_dossier WHERE {' AND '.join(clauses)}
                       ORDER BY jours_restants NULLS LAST, date_depot DESC""", params)
    reference = ligne("SELECT max(date_reference) AS d FROM diffusion.ads_dossier")
    return {"avertissement": AVERTISSEMENT_FICTIF, "date_reference": reference["d"] if reference else None,
            "delais": DELAIS, "dossiers": rangs}


@router.get("/dossiers/bilan", summary="Dossiers fictifs par statut et par décision")
def dossiers_bilan() -> dict:
    return {
        "avertissement": AVERTISSEMENT_FICTIF,
        "statuts": lignes("SELECT statut, count(*)::int AS nb FROM diffusion.ads_dossier GROUP BY statut ORDER BY statut"),
        "decisions": lignes("""SELECT decision, count(*)::int AS nb FROM diffusion.ads_dossier WHERE decision IS NOT NULL
                               GROUP BY decision ORDER BY nb DESC"""),
        "delai_moyen": lignes("""SELECT type_dau, round(avg(date_decision - date_complet))::int AS jours, count(*)::int AS nb
                                 FROM diffusion.ads_dossier WHERE date_decision IS NOT NULL GROUP BY type_dau ORDER BY type_dau"""),
        "alertes": ligne("SELECT count(*)::int AS nb FROM diffusion.ads_dossier WHERE jours_restants <= 15")["nb"],
    }


@router.get("/dossiers/{ident}", summary="Détail d'un dossier fictif : étapes, consultations, délai")
def dossier(ident: int = Path(..., ge=1)) -> dict:
    d = ligne("SELECT *, ST_X(geom) AS lon, ST_Y(geom) AS lat FROM diffusion.ads_dossier WHERE id = %s", (ident,))
    if not d:
        raise HTTPException(404, "Dossier inconnu.")
    d.pop("geom", None)
    d["evenements"] = lignes("SELECT date_evenement, etape, libelle FROM diffusion.ads_evenement WHERE dossier_id = %s ORDER BY date_evenement, id", (ident,))
    d["consultations"] = lignes("SELECT service, motif, date_envoi, date_avis, avis FROM diffusion.ads_consultation WHERE dossier_id = %s ORDER BY date_envoi", (ident,))
    d["avertissement"] = AVERTISSEMENT_FICTIF
    return d


def alertes(f: dict) -> list[dict]:
    """Alertes d'instruction déduites des servitudes et prescriptions de la parcelle."""
    sortie = []
    for s in f["servitudes"]:
        texte = ALERTES_SUP.get(str(s["categorie"]).lower())
        if texte:
            sortie.append({"origine": "servitude", "code": s["categorie"], "nom": s["nomsuplitt"], "texte": texte})
    vus = set()
    for p in f["prescriptions"]:
        for code, sous, texte in ALERTES_PSC:
            if p["typepsc"] == code and (sous is None or p["stypepsc"] == sous) and (code, sous) not in vus:
                vus.add((code, sous))
                sortie.append({"origine": "prescription", "code": f"{p['typepsc']}-{p['stypepsc']}", "nom": p["libelle"], "texte": texte})
    return sortie


@router.get("/renseignements/{idu}", summary="Fiche de renseignements d'urbanisme d'une parcelle, avec alertes")
def renseignements(idu: str = Path(..., pattern=r"^\d{5}[0-9A-Z]{3}[0-9A-Z]{2}\d{4}$")) -> dict:
    f = fiche(idu)
    categories = {str(s["categorie"]).lower() for s in f["servitudes"]}
    majoration = bool(categories & MAJORATION)
    delais = {t: {**v, "majoration_mois": 1 if majoration else 0, "total_mois": v["mois"] + (1 if majoration else 0)}
              for t, v in DELAIS.items()}
    return {**f, "alertes": alertes(f), "delais": delais, "majoration": majoration}


@router.get("/regles", summary="Délais et alertes utilisés par la fiche de renseignements")
def regles() -> dict:
    return {"delais": DELAIS, "majoration": sorted(MAJORATION), "alertes_sup": ALERTES_SUP,
            "alertes_psc": [{"typepsc": c, "stypepsc": s, "texte": t} for c, s, t in ALERTES_PSC],
            "references": "Code de l'urbanisme, articles R423-23 (délais de droit commun) et R423-24 (majoration)."}


@router.get("/sitadel/carreaux", summary="Autorisations par carreau de 200 m et par année, en GeoJSON EPSG:4326")
def sitadel_carreaux(fichier: Fichier = "logements") -> dict:
    rangs = lignes("""SELECT id, annee, type_dau, nb, nb_annule, nb_lgt, surf_loc,
                             round(ST_X(ST_Transform(geom, 4326))::numeric, 5)::float AS lon,
                             round(ST_Y(ST_Transform(geom, 4326))::numeric, 5)::float AS lat
                      FROM diffusion.sitadel_carreau WHERE fichier = %s ORDER BY annee, id""", (fichier,))
    return {"type": "FeatureCollection", "taille_m": 200, "features": [
        {"type": "Feature", "id": r.pop("id"), "geometry": {"type": "Point", "coordinates": [r.pop("lon"), r.pop("lat")]}, "properties": r}
        for r in rangs]}
