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
                             ON l.reglement = regexp_replace(z.urlfic, '^.*/|[.]pdf$', '', 'g')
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
                                document, document_page, page_liste, plan, idsup
                         FROM diffusion.parcelle_servitude_droit
                         WHERE idu = %s AND surface_m2 >= %s
                         ORDER BY geometrie_fictive, categorie, part DESC""", (idu, SEUIL_M2))
    absentes = lignes("SELECT code, titre, page, plan FROM diffusion.sup_absente WHERE insee = %s ORDER BY code", (insee,))
    return {"touchees": touchees, "absentes": absentes, "liste_url": LISTE_SUP}


PREEMPTION = "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/05_Preemption/"


def preemption(idu: str, insee: str) -> dict:
    """Bloc C : DPU simple (zones U et AU, notice 5A), DPU renforcé et ZAD (atlas 5B numérisé)."""
    statuts = lignes("""SELECT type, statut, part, couverture, methode FROM diffusion.parcelle_preemption
                        WHERE idu = %s AND type IN ('dpu', 'dpur', 'zad') ORDER BY type""", (idu,))
    # Délibérations de la commune, et celles qui valent pour toutes les communes (DPU des zones U et AU).
    deliberations = lignes("""SELECT type, insee, secteur, dates, page FROM diffusion.preemption_deliberation
                              WHERE insee = %s OR insee IS NULL ORDER BY type, page, secteur""", (insee,))
    planches = lignes("""SELECT k.planche, k.page, k.statut, k.carreaux_mesures, k.erreur_mediane_m, k.erreur_p90_m, k.erreur_max_m
                         FROM diffusion.preemption_planche k JOIN diffusion.parcelle_l93 p ON ST_Intersects(k.geom, p.geom)
                         WHERE p.idu = %s ORDER BY k.statut, k.planche""", (idu,))
    commune = ligne("SELECT part_calee, planches_calees, planches_non_calees FROM diffusion.preemption_commune WHERE insee = %s",
                    (insee,))
    return {"statuts": statuts, "deliberations": deliberations, "planches": planches, "commune": commune,
            "notice_url": PREEMPTION + "5A_Notice_annexes_preemption.pdf", "atlas_url": PREEMPTION + "5B_ATLAS_PREEMPTION.pdf"}


ANNEXES_RISQUES = "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/01_Servitudes_Utilite_publique/"
# Taxe d'aménagement : valeur forfaitaire hors Île-de-France, lue sur service-public.gouv.fr (fiche F23263).
VALEUR_FORFAITAIRE = {"annee": 2026, "euros_m2": 892, "source": "https://www.service-public.gouv.fr/particuliers/vosdroits/F23263",
                      "verifie": "Fiche vérifiée le 01/01/2026 par la DILA ; lue le 28/12/2026"}


def risques(idu: str, insee: str) -> dict:
    """Bloc D : PPR connus, zonage des PPRT et des PPRN publiés, argiles, sols pollués, séisme, radon, taxe d'aménagement."""
    return {
        "commune": ligne("SELECT sismicite_code, sismicite, radon_classe FROM diffusion.commune_risque WHERE insee = %s", (insee,)),
        "ppr": lignes("""SELECT id_gaspar, famille, libelle, modele, date_modification, zonage_existe, types
                         FROM diffusion.ppr_commune WHERE insee = %s ORDER BY famille, libelle""", (insee,)),
        "pprt": lignes("""SELECT id_gaspar, nom, codezone, typereg, urlfic, part FROM diffusion.parcelle_pprt
                          WHERE idu = %s ORDER BY part DESC""", (idu,)),
        "pprn": lignes("""SELECT id_gaspar, idsup, libelle, zonage, reglement, typereg, codes, part, present, tolerance_m
                          FROM diffusion.parcelle_pprn WHERE idu = %s ORDER BY id_gaspar, typereg DESC""", (idu,)),
        "argile": lignes("SELECT classe, part FROM diffusion.parcelle_argile WHERE idu = %s ORDER BY classe DESC", (idu,)),
        "sis": lignes("SELECT id_inventaire, nom, part FROM diffusion.parcelle_sis WHERE idu = %s", (idu,)),
        "taxe": ligne("""SELECT taux_communal, origine, date_effet, taux_departemental, date_effet_departement
                         FROM diffusion.parcelle_ta WHERE idu = %s""", (idu,)),
        "valeur_forfaitaire": VALEUR_FORFAITAIRE,
        "annexes_url": ANNEXES_RISQUES,
    }


def autorisations(idu: str) -> dict:
    """Bloc E : autorisations Sitadel des carreaux de 200 m autour de la parcelle (3 × 3 carreaux).

    Aucune autorisation individuelle : les comptes viennent des carreaux déjà agrégés (décision 013).
    """
    proches = lignes("""
        WITH p AS (SELECT floor(ST_X(c) / 200)::int AS cx, floor(ST_Y(c) / 200)::int AS cy
                   FROM (SELECT ST_PointOnSurface(geom) AS c FROM diffusion.parcelle_l93 WHERE idu = %s) s)
        SELECT k.fichier, k.type_dau, k.annee, sum(k.nb)::int AS nb, sum(k.nb_annule)::int AS nb_annule,
               sum(k.nb_lgt)::int AS nb_lgt
        FROM diffusion.sitadel_carreau k, p
        WHERE floor((k.x - 100) / 200)::int BETWEEN p.cx - 1 AND p.cx + 1
          AND floor((k.y - 100) / 200)::int BETWEEN p.cy - 1 AND p.cy + 1
          AND k.annee >= extract(year FROM current_date)::int - 4
        GROUP BY 1, 2, 3 ORDER BY 3 DESC, 1, 2""", (idu,))
    return {"sitadel": proches, "fenetre_m": 600}


LISTE_SUP = ("https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/01_Servitudes_Utilite_publique/"
             "1A_Liste_SUP/1A1_Liste_Recap_SUP.pdf")
SOURCES = ("gpu_plui", "gam_reglement", "etalab_cadastre", "gpu_sup", "gpu_sup_actes", "gam_liste_sup",
           "gam_notice_preemption", "gam_atlas_preemption", "georisques_api", "georisques_wfs", "ddt38_pprt", "ddt38_pprn_38DDT20040028", "ddt38_pprn_38DDT20190003",
           "ddt38_pprn_38DDT20060002", "dgfip_ta", "sdes_sitadel", "gpu_plui_versions")



def evolution(idu: str) -> dict:
    """Bloc F : changements du PLUi entre les archives du 05/03/2026 et du 15/09/2026 (seuil 1 m², docs/methodes.md)."""
    versions = ligne("SELECT avant, apres FROM diffusion.evolution_versions")
    changements = lignes("""SELECT nature, typepsc, stypepsc, objet, avant, apres, part_ecart, en_limite, consequence, effet, libelle_cnig
                            FROM diffusion.parcelle_evolution WHERE idu = %s
                            ORDER BY nature IN ('correction', 'pièce'), en_limite, nature <> 'zone', nature, objet""", (idu,))
    return {"versions": versions, "changements": changements}

@router.get("/parcelles/{idu}", summary="Faits de droit de l'urbanisme d'une parcelle",
            description="Règles du PLUi avec leur effet, leur code CNIG et leur page du règlement ; servitudes d'utilité publique avec acte et gestionnaire ; préemption ; risques et taxe d'aménagement.")
def faits(idu: str = Path(..., pattern=IDU)) -> dict:
    p = _parcelle(idu)
    sources = lignes("""SELECT source_id, nom, producteur, licence, version, date_version, date_telechargement, url
                        FROM ref.source WHERE source_id = ANY(%s) ORDER BY source_id""", (list(SOURCES),))
    return {"parcelle": p, "regles": regles(idu), "servitudes": servitudes(idu, p["insee"]),
            "preemption": preemption(idu, p["insee"]), "risques": risques(idu, p["insee"]),
            "autorisations": autorisations(idu), "evolution": evolution(idu),
            "sources": sources, "mention": MENTION}


@router.get("/communes/{insee}/evolution", summary="Parcelles touchées par la dernière procédure du PLUi",
            description="Parcelles dont une règle du PLUi change entre les versions du 05/03/2026 et du 15/09/2026. "
                        "Les corrections d'écriture et les liens modifiés sont séparés des changements de règle.")
def evolution_commune(insee: str = Path(..., pattern=r"^\d{5}$")) -> dict:
    parcelles = lignes("""SELECT idu, natures, change_regle, change_regle_net FROM diffusion.evolution_commune
                          WHERE insee = %s ORDER BY NOT change_regle_net, NOT change_regle, idu""", (insee,))
    return {"insee": insee, "versions": ligne("SELECT avant, apres FROM diffusion.evolution_versions"),
            "parcelles": parcelles, "mention": MENTION}
