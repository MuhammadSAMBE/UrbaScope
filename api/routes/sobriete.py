"""Espace 5 : consommation d'espaces NAF, trajectoire indicative, population et logements."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from ..db import ligne, lignes

router = APIRouter(prefix="/sobriete", tags=["Sobriété foncière"])

Insee = Query(None, pattern=r"^(?:[0-9]{2}|2[AB])[0-9]{3}$")
USAGES = {"habitat": "Habitat", "activite": "Activité", "mixte": "Mixte", "route": "Infrastructures routières",
          "fer": "Infrastructures ferroviaires", "inconnu": "Destination inconnue"}

# Textes vérifiés le 28/12/2026. Les liens sont ceux des pages lues ce jour-là.
TEXTES = [
    {"texte": "Loi n° 2021-1104 du 22 août 2021, dite Climat et résilience, article 191",
     "contenu": "Objectif national : zéro artificialisation nette en 2050. D'ici 2031, réduire de moitié au moins la consommation "
                "d'espaces naturels, agricoles et forestiers par rapport à 2011-2021.",
     "statut": "en vigueur", "lien": "https://www.anil.org/aj-loi-artificialisation-sols-zan/"},
    {"texte": "Loi n° 2021-1104 du 22 août 2021, article 194",
     "contenu": "La consommation d'espaces est la création ou l'extension effective d'espaces urbanisés. L'objectif est décliné "
                "dans le SRADDET, puis le SCoT et le PLUi.",
     "statut": "en vigueur", "lien": "https://www.anil.org/aj-loi-artificialisation-sols-zan/"},
    {"texte": "Loi n° 2023-630 du 20 juillet 2023",
     "contenu": "Une commune couverte par un PLU, un document en tenant lieu ou une carte communale ne peut être privée "
                "d'un hectare de consommation sur 2021-2031.",
     "statut": "en vigueur", "lien": "https://www.anil.org/aj-loi-artificialisation-sols-zan/"},
    {"texte": "Loi n° 2026-403 du 26 mai 2026 de simplification de la vie économique",
     "contenu": "Ses dispositions sur le décompte des espaces consommés ont été censurées (décision n° 2026-903 DC du 21 mai 2026). "
                "Elle ne change pas la trajectoire.",
     "statut": "promulguée sans les dispositions ZAN",
     "lien": "https://www.reglementation-environnement.com/loi-trace-zan-mai-2026-decrets-application-collectivites/"},
    {"texte": "Proposition de loi TRACE",
     "contenu": "Adoptée par le Sénat. Non inscrite à l'ordre du jour de l'Assemblée nationale au 24 juin 2026, "
                "d'après la réponse de la ministre au Sénat.",
     "statut": "en navette, non applicable", "lien": "https://www.senat.fr/questions/base/2026/qSEQ26060949G.html"},
]

METHODE = ("Trajectoire indicative : moitié de la consommation 2011-2021 de la commune, au moins un hectare. "
           "L'enveloppe légale est fixée par le SRADDET puis le SCoT de la région grenobloise. Elle n'est pas chargée ici.")


@router.get("/communes", summary="Consommation, trajectoire indicative, population et logements par commune")
def communes() -> dict:
    rangs = lignes("SELECT * FROM diffusion.conso_bilan ORDER BY nom")
    return {"methode": METHODE, "communes": rangs, "metropole": metropole()}


def metropole() -> dict:
    """Agrégat des 49 communes. L'enveloppe métropolitaine est la moitié de la référence, sans garantie communale."""
    m = ligne("""SELECT round(sum(ref_2011_2021_ha)::numeric, 2)::float AS ref_2011_2021_ha,
                        round(sum(conso_2021_2025_ha)::numeric, 2)::float AS conso_2021_2025_ha,
                        round(sum(ref_2011_2021_ha)::numeric / 2, 2)::float AS enveloppe_ha,
                        round(sum(enveloppe_ha)::numeric, 2)::float AS somme_enveloppes_communales_ha,
                        sum(surface_commune_ha)::int AS surface_commune_ha,
                        round(sum(conso_2012_2023_ha)::numeric, 2)::float AS conso_2012_2023_ha,
                        sum(pop_2012)::int AS pop_2012, sum(pop_2023)::int AS pop_2023,
                        sum(logements_2012)::int AS logements_2012, sum(logements_2023)::int AS logements_2023,
                        sum(vacants_2012)::int AS vacants_2012, sum(vacants_2023)::int AS vacants_2023,
                        sum(logements_autorises_2021_2024)::int AS logements_autorises_2021_2024,
                        count(*) FILTER (WHERE part_enveloppe_pct >= 100)::int AS communes_au_dela
                 FROM diffusion.conso_bilan""")
    m["part_enveloppe_pct"] = round(100 * m["conso_2021_2025_ha"] / m["enveloppe_ha"]) if m["enveloppe_ha"] else None
    return m


@router.get("/annuel", summary="Flux annuels par destination, pour une commune ou la métropole")
def annuel(insee: str | None = Insee) -> dict:
    if insee and not ligne("SELECT 1 AS ok FROM diffusion.conso_bilan WHERE insee = %s", (insee,)):
        raise HTTPException(404, "Commune hors de la métropole.")
    rangs = lignes("""SELECT annee, usage, round(sum(surface_ha)::numeric, 3)::float AS surface_ha
                      FROM diffusion.conso_annuelle WHERE %(insee)s::text IS NULL OR insee = %(insee)s
                      GROUP BY annee, usage ORDER BY annee, usage""", {"insee": insee})
    return {"insee": insee, "usages": USAGES, "flux": rangs}


@router.get("/textes", summary="Textes de loi de la trajectoire, vérifiés à une date donnée")
def textes() -> dict:
    return {"verifie_le": "2026-12-28", "methode": METHODE, "textes": TEXTES}
