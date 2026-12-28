"""Espace 4 : Sitadel sans donnée personnelle, dossiers fictifs, délais et alertes d'instruction."""
import json
import re
from pathlib import Path

import psycopg
import pytest

from api.routes.ads import ALERTES_SUP, DELAIS, MAJORATION, alertes, regles
from etl.python.ads import CONSULTATIONS, DELAI_MOIS, _plus_mois

# Colonnes de Sitadel qui identifient une personne ou un dossier : jamais chargées ni diffusées.
INTERDITES = {"denom_dem", "siren_dem", "siret_dem", "codpost_dem", "localite_dem", "num_dau", "adr_num_ter",
              "adr_typevoie_ter", "adr_libvoie_ter", "adr_lieudit_ter", "adr_localite_ter", "adr_codpost_ter", "adresse"}


def test_delais_identiques_entre_chargement_et_api():
    """Le générateur et l'API appliquent les mêmes délais de l'article R423-23."""
    assert DELAI_MOIS == {t: v["mois"] for t, v in DELAIS.items()}
    assert DELAI_MOIS == {"DP": 1, "PCMI": 2, "PD": 2, "PC": 3, "PA": 3}
    assert MAJORATION == {c for c, (_, _, majore) in CONSULTATIONS.items() if majore} == {"ac1", "ac4"}


@pytest.mark.parametrize("depart,mois,attendu", [
    ("2026-01-31", 1, "2026-02-28"), ("2024-01-31", 1, "2024-02-29"), ("2026-11-14", 1, "2026-12-14"), ("2026-10-31", 3, "2027-01-31"),
])
def test_ajout_de_mois(depart, mois, attendu):
    from datetime import date
    assert _plus_mois(date.fromisoformat(depart), mois) == date.fromisoformat(attendu)


CAS = json.loads((Path(__file__).parents[1] / "jeux" / "alertes_cas.json").read_text(encoding="utf-8"))


def test_regles_figees_pour_le_navigateur():
    """Le jeu partagé avec Vitest reprend les règles servies : la carte et l'API alertent pareil."""
    assert CAS["regles"] == regles()
    assert set(ALERTES_SUP) >= MAJORATION


@pytest.mark.parametrize("cas", CAS["fiches"], ids=lambda c: c["nom"])
def test_alertes_sur_les_cas(cas):
    # EL7 n'a pas d'alerte ; deux emplacements réservés ne donnent qu'une alerte.
    assert [a["code"] for a in alertes(cas)] == cas["codes"]
    assert bool({s["categorie"].lower() for s in cas["servitudes"]} & MAJORATION) == cas["majoration"]


def test_sitadel_sans_colonne_personnelle(admin):
    with admin.cursor() as cur:
        cur.execute("""SELECT table_schema || '.' || table_name, column_name FROM information_schema.columns
                       WHERE (table_schema = 'ads' AND table_name = 'sitadel') OR (table_schema = 'diffusion' AND table_name LIKE 'sitadel%%')""")
        colonnes = cur.fetchall()
    assert colonnes
    assert not [c for c in colonnes if c[1] in INTERDITES]
    # La diffusion ne porte ni référence cadastrale ni identifiant de parcelle.
    assert not [c for c in colonnes if c[0].startswith("diffusion.") and c[1] in {"idu", "section", "numero", "date_autorisation"}]


def test_lecteur_ne_lit_pas_sitadel_brut():
    with psycopg.connect() as cnx, cnx.cursor() as cur:
        for table in ("ads.sitadel", "ads.dossier", "ads.evenement"):
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                cur.execute(f"SELECT 1 FROM {table} LIMIT 1")
            cnx.rollback()


def test_carreaux_sur_la_grille_de_200_m(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT count(*), count(*) FILTER (WHERE (x - 100) % 200 <> 0 OR (y - 100) % 200 <> 0), min(nb) FROM diffusion.sitadel_carreau")
        n, hors_grille, minimum = cur.fetchone()
    assert n > 1000 and hors_grille == 0 and minimum >= 1


def test_dossiers_fictifs_marques_et_coherents(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT count(*), bool_and(fictif), count(DISTINCT numero) FROM ads.dossier")
        n, fictifs, numeros = cur.fetchone()
        assert n == 400 and fictifs and numeros == n
        cur.execute("SELECT numero FROM ads.dossier")
        assert all(re.fullmatch(r"(DP|PC|PA|PD) 038 \d{3} \d{2} X\d{4}", r[0]) for r in cur.fetchall())
        # Date limite : dossier complet plus le délai de droit commun et la majoration éventuelle.
        cur.execute("""SELECT count(*) FROM ads.dossier WHERE date_complet IS NOT NULL
                       AND date_limite <> (date_complet + make_interval(months => delai_mois + majoration_mois))::date""")
        assert cur.fetchone()[0] == 0
        # La majoration ne vient que d'une servitude AC1 ou AC4 sur la parcelle.
        cur.execute("""SELECT count(*) FROM ads.dossier d WHERE (d.majoration_mois > 0) <> EXISTS (
                         SELECT 1 FROM foncier.parcelle_servitude ps JOIN planif.servitude s USING (gid, geom_type)
                         WHERE ps.idu = d.idu AND lower(s.suptype) IN ('ac1', 'ac4'))""")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT count(*) FROM ads.dossier WHERE statut = 'décidé' AND (decision IS NULL OR date_decision IS NULL)")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT count(*) FROM ads.dossier WHERE statut = 'incomplet' AND date_limite IS NOT NULL")
        assert cur.fetchone()[0] == 0


def test_api_dossiers(client):
    r = client.get("/ads/dossiers").json()
    assert "fictifs" in r["avertissement"] and len(r["dossiers"]) == 400
    alerte = client.get("/ads/dossiers", params={"alerte": "true"}).json()["dossiers"]
    assert alerte and all(d["jours_restants"] <= 15 for d in alerte)
    d = client.get(f"/ads/dossiers/{r['dossiers'][0]['id']}").json()
    assert d["fictif"] and d["evenements"][0]["etape"] == "dépôt"
    dates = [e["date_evenement"] for e in d["evenements"]]
    assert dates == sorted(dates)


@pytest.mark.parametrize("url,code", [
    ("/ads/dossiers?statut=perdu", 422), ("/ads/dossiers?insee=381", 422), ("/ads/dossiers/0", 422),
    ("/ads/dossiers/999999", 404), ("/ads/renseignements/38185", 422), ("/ads/sitadel/carreaux?fichier=tout", 422),
])
def test_api_refus(client, url, code):
    assert client.get(url).status_code == code


def test_renseignements_abords_de_monument(client):
    r = client.get("/ads/renseignements/38185000AC0095").json()
    assert r["majoration"] and r["delais"]["PC"]["total_mois"] == 4
    assert any(a["code"].lower() == "ac1" for a in r["alertes"])
    assert "sans valeur juridique" in r["mention"]


def test_sitadel_par_commune(client):
    lignes = client.get("/ads/sitadel/communes", params={"fichier": "logements", "insee": "38229"}).json()
    assert lignes and all(l["insee"] == "38229" and l["nb_lgt"] >= 0 for l in lignes)
    precision = client.get("/ads/sitadel/precision").json()["precision"]
    assert {p["precision"] for p in precision} == {"parcelle", "section", "commune"}
