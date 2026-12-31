"""Enchaîne les étapes de chargement. Chaque étape est relançable sans doublon.

Usage : python3 -m etl.python.charger [étape ...]
Sans argument, toutes les étapes sont lancées dans l'ordre.
"""
from __future__ import annotations

import sys

from . import ads, evolution, foncier, memoire, memoire_annonce, plui, pprn, preemption, referentiels, reglement, risques, schema, servitudes, sobriete
from .commun import connexion


def derives() -> None:
    """Vues dérivées 50 à 69 ; 60 et au-delà portent le volet droit."""
    schema.appliquer("[56][0-9]_*.sql")
    # 50 supprime diffusion.zone_urba en cascade, avec les vues du contrôle (14) qui en dépendent.
    # Si le contrôle a déjà tourné, ses vues sont recréées ; sinon « make controler » les créera.
    with connexion() as cnx, cnx.cursor() as cur:
        cur.execute("SELECT to_regclass('planif.anomalie') IS NOT NULL")
        deja = cur.fetchone()[0]
    if deja:
        schema.appliquer("1[0-9]_*.sql")


ETAPES = {
    "schema": schema.appliquer,
    "codes": referentiels.codes_cnig,
    "plui": plui.charger,
    "communes": referentiels.communes,
    "parcelles": referentiels.parcelles,
    "communes_cadastre": referentiels.communes_cadastre,
    "servitudes": referentiels.servitudes,
    "servitudes_actes": servitudes.charger,
    "reglement": reglement.charger,
    "preemption": preemption.charger,
    "risques": risques.charger,
    "pprn": pprn.charger,
    "versions_plui": evolution.charger,
    "memoire": memoire.charger,
    "memoire_annonce": memoire_annonce.charger,
    "dvf": foncier.dvf,
    "batiments": foncier.batiments,
    "emprises": foncier.emprises,
    "pente": foncier.pente,
    "sitadel": ads.sitadel,
    "dossiers_ads": ads.dossiers_fictifs,
    "conso": sobriete.charger,
    "recensement": sobriete.recensement,
    "derives": derives,
}


def main(noms: list[str]) -> None:
    for nom in noms or list(ETAPES):
        if nom not in ETAPES:
            raise SystemExit(f"Étape inconnue : {nom}. Étapes : {', '.join(ETAPES)}")
        ETAPES[nom]()


if __name__ == "__main__":
    main(sys.argv[1:])
