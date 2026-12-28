"""Volet droit de l'urbanisme : les faits d'une parcelle, bloc par bloc.

L'API rend des faits sourcés et datés. L'avis (favorable, sous conditions, défavorable,
à vérifier) est calculé par l'interface, à partir de ces faits et du projet choisi :
une seule règle de calcul, testée, pour le mode complet et pour la démo.
"""
from __future__ import annotations

import json

from fastapi import APIRouter, HTTPException, Path

from ..db import ligne, lignes
from .plui import MENTION

router = APIRouter(prefix="/droit", tags=["Droit de l'urbanisme"])

IDU = r"^\d{5}[0-9A-Z]{3}[0-9A-Z]{2}\d{4}$"
# En dessous de 1 m² ou de 1 % de la parcelle, un recouvrement vient d'un écart de tracé
# entre le cadastre et le PLUi (voir docs/methodes.md, seuil des contacts).
SEUIL_M2 = 1.0


def _parcelle(idu: str) -> dict:
    p = ligne("""SELECT p.idu, p.insee, c.nom AS commune, p.section, p.numero, p.contenance,
                        round(ST_Area(p.geom))::int AS surface_m2, p.maj,
                        ST_AsGeoJSON(ST_Transform(p.geom, 4326), 6) AS geojson,
                        ARRAY[ST_XMin(b), ST_YMin(b), ST_XMax(b), ST_YMax(b)] AS bbox
                 FROM diffusion.parcelle_l93 p JOIN diffusion.commune c USING (insee),
                      LATERAL (SELECT Box2D(ST_Transform(p.geom, 4326)) b) bb
                 WHERE p.idu = %s""", (idu,))
    if not p:
        raise HTTPException(404, "Parcelle inconnue.")
    p["geometrie"] = json.loads(p.pop("geojson"))
    return p


def regles(idu: str) -> dict:
    """Bloc A : zones et prescriptions du PLUi qui touchent la parcelle."""
    # Article 1.1 du règlement de zone : logement neuf interdit ou conditionnel (ref/plui/zones_logement.csv).
    zones = lignes("""SELECT z.libelle, z.libelong, z.typezone, z.urlfic, round(z.surface_m2)::int AS surface_m2,
                             round(z.part::numeric, 4)::float AS part,
                             l.regle AS logement, l.secteur AS logement_secteur, l.exception AS logement_exception,
                             l.page AS logement_page, l.extrait AS logement_extrait
                      FROM diffusion.parcelle_zone z
                      LEFT JOIN diffusion.zone_logement l
                             ON l.reglement = regexp_replace(z.urlfic, '^.*/|\.pdf$', '', 'g')
                      WHERE z.idu = %s AND z.surface_m2 >= %s
                      ORDER BY z.part DESC""", (idu, SEUIL_M2))
    prescriptions = lignes("""
        SELECT x.geom_type, x.gid, x.libelle, x.txt, x.typepsc, x.stypepsc, x.effet, x.effet_inconnu, x.resume,
               x.section, x.libelle_cnig, x.page_cnig, x.document, x.url, x.page, x.methode,
               CASE WHEN x.geom_type = 's' THEN round(ST_Area(ST_Intersection(x.geom, p.geom)))::int END AS surface_m2,
               CASE WHEN x.geom_type = 's' THEN round((ST_Area(ST_Intersection(x.geom, p.geom))
                                                     / NULLIF(ST_Area(p.geom), 0))::numeric, 4)::float END AS part,
               CASE WHEN x.geom_type = 'l' THEN round(ST_Length(ST_Intersection(x.geom, p.geom)))::int END AS longueur_m
        FROM diffusion.parcelle_l93 p
        JOIN diffusion.prescription_droit x ON ST_Intersects(x.geom, p.geom)
        WHERE p.idu = %s
          AND (x.geom_type <> 's' OR ST_Area(ST_Intersection(x.geom, p.geom)) >= %s)
          AND (x.geom_type <> 'l' OR ST_Length(ST_Intersection(x.geom, p.geom)) >= 0.5)
        ORDER BY CASE x.effet WHEN 'interdit' THEN 1 WHEN 'limite' THEN 2 WHEN 'oblige' THEN 3
                              WHEN 'protège' THEN 4 ELSE 5 END, x.typepsc, x.stypepsc, x.libelle""",
                           (idu, SEUIL_M2))
    doc = ligne("SELECT idurba, datappro, nomproc FROM diffusion.doc_urba LIMIT 1")
    return {"zones": zones, "prescriptions": prescriptions, "document": doc}


def servitudes(idu: str, insee: str) -> dict:
    """Bloc B : servitudes qui touchent la parcelle, et catégories citées pour la commune sans données publiées."""
    touchees = lignes("""SELECT categorie, nom, typeass, typegen, geometrie_fictive, protection, gestionnaire,
                                coalesce(actes, '[]'::json) AS actes, surface_m2, part, titre, effet, resume,
                                document, document_page, page_liste, plan
                         FROM diffusion.parcelle_servitude_droit
                         WHERE idu = %s AND surface_m2 >= %s
                         ORDER BY geometrie_fictive, categorie, part DESC""", (idu, SEUIL_M2))
    absentes = lignes("SELECT code, titre, page, plan FROM diffusion.sup_absente WHERE insee = %s ORDER BY code", (insee,))
    return {"touchees": touchees, "absentes": absentes, "liste_url": LISTE_SUP}


LISTE_SUP = ("https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/01_Servitudes_Utilite_publique/"
             "1A_Liste_SUP/1A1_Liste_Recap_SUP.pdf")
SOURCES = ("gpu_plui", "gam_reglement", "etalab_cadastre", "gpu_sup", "gpu_sup_actes", "gam_liste_sup")


@router.get("/parcelles/{idu}", summary="Faits de droit de l'urbanisme d'une parcelle",
            description="Règles du PLUi avec leur effet, leur code CNIG et leur page du règlement ; servitudes d'utilité publique avec acte et gestionnaire.")
def faits(idu: str = Path(..., pattern=IDU)) -> dict:
    p = _parcelle(idu)
    sources = lignes("""SELECT source_id, nom, producteur, licence, version, date_version, date_telechargement, url
                        FROM ref.source WHERE source_id = ANY(%s) ORDER BY source_id""", (list(SOURCES),))
    return {"parcelle": p, "regles": regles(idu), "servitudes": servitudes(idu, p["insee"]), "sources": sources, "mention": MENTION}
