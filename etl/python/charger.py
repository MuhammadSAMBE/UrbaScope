"""Enchaîne les étapes de chargement. Chaque étape est relançable sans doublon.

Usage : python3 -m etl.python.charger [étape ...]
Sans argument, toutes les étapes sont lancées dans l'ordre.
"""
from __future__ import annotations

import sys

from . import ads, foncier, plui, preemption, referentiels, reglement, risques, schema, servitudes, sobriete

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
    "dvf": foncier.dvf,
    "batiments": foncier.batiments,
    "emprises": foncier.emprises,
    "pente": foncier.pente,
    "sitadel": ads.sitadel,
    "dossiers_ads": ads.dossiers_fictifs,
    "conso": sobriete.charger,
    "recensement": sobriete.recensement,
    "derives": lambda: schema.appliquer("5[0-9]_*.sql"),
}


def main(noms: list[str]) -> None:
    for nom in noms or list(ETAPES):
        if nom not in ETAPES:
            raise SystemExit(f"Étape inconnue : {nom}. Étapes : {', '.join(ETAPES)}")
        ETAPES[nom]()


if __name__ == "__main__":
    main(sys.argv[1:])
