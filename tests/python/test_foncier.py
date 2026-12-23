"""Espace 3 : prix DVF agrégés, potentiel foncier, comparaison de secteurs."""
import json
from pathlib import Path

import psycopg
import pytest

from api.routes.foncier import Parametres, filtre_potentiel

CAS = json.loads((Path(__file__).parents[1] / "jeux" / "potentiel_cas.json").read_text(encoding="utf-8"))

# Carré d'environ 600 m de côté au centre de Grenoble, et carré de 50 m (0,25 ha).
CENTRE = {"type": "Polygon", "coordinates": [[[5.720, 45.186], [5.728, 45.186], [5.728, 45.191], [5.720, 45.191], [5.720, 45.186]]]}
MINUSCULE = {"type": "Polygon", "coordinates": [[[5.7240, 45.1880], [5.7246, 45.1880], [5.7246, 45.1885], [5.7240, 45.1885], [5.7240, 45.1880]]]}
NOEUD = {"type": "Polygon", "coordinates": [[[5.72, 45.18], [5.73, 45.19], [5.73, 45.18], [5.72, 45.19], [5.72, 45.18]]]}


@pytest.mark.parametrize("scenario", CAS["scenarios"], ids=lambda s: s["nom"])
def test_filtre_sql_sur_les_cas(admin, scenario):
    """Le filtre SQL de l'API et le filtre de la carte (test Vitest) lisent les mêmes cas."""
    where, params = filtre_potentiel(Parametres(**scenario["parametres"]))
    colonnes = list(CAS["candidats"][0])
    with admin.cursor() as cur:
        cur.execute("""CREATE TEMP TABLE IF NOT EXISTS cas (nom text, surface_m2 int, bati_pct int, pente_pct int, pente_inconnue bool, largeur_m int, entoure bool,
                       typezone text, emprise text, inconstructible_pct int, emplacement_reserve bool, oap bool, paysage bool,
                       risque bool, patrimoine bool)""")
        cur.execute("TRUNCATE cas")
        cur.executemany(f"INSERT INTO cas ({', '.join(colonnes)}) VALUES ({', '.join(['%s'] * len(colonnes))})",
                        [[c[k] for k in colonnes] for c in CAS["candidats"]])
        cur.execute(f"SELECT nom FROM cas c WHERE {where}", params)
        retenus = sorted(r[0] for r in cur.fetchall())
    admin.rollback()
    assert retenus == sorted(scenario["retenus"])


def test_groupes_dvf_au_moins_5_ventes(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT count(*), min(nb) FROM diffusion.dvf_prix")
        n, minimum = cur.fetchone()
    assert n > 500 and minimum >= 5


def test_mutation_comptee_une_fois(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT count(DISTINCT id_mutation) FROM foncier.dvf_ligne")
        distinctes = cur.fetchone()[0]
        cur.execute("SELECT count(*) FROM foncier.dvf_mutation")
        assert cur.fetchone()[0] == distinctes
        # Une mutation de plusieurs lignes garde une seule valeur foncière : elle n'est pas sommée.
        cur.execute("""SELECT l.id_mutation, max(l.valeur_fonciere), m.valeur FROM foncier.dvf_ligne l
                       JOIN foncier.dvf_mutation m USING (id_mutation)
                       GROUP BY l.id_mutation, m.valeur HAVING count(*) > 3 LIMIT 20""")
        for _, ligne, mutation in cur.fetchall():
            assert ligne == mutation


def test_vente_en_bloc_ecartee(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT DISTINCT typologie, motif_exclusion FROM foncier.dvf_mutation WHERE nb_appartement + nb_maison > 1")
        assert set(cur.fetchall()) <= {("autre", "plusieurs logements (vente en bloc)"), ("autre", "local d'activité")}


def test_lecteur_ne_voit_aucune_vente(client):
    """Le rôle de l'API ne lit pas les tables de ventes, seulement les agrégats."""
    with psycopg.connect() as cnx, cnx.cursor() as cur:
        for table in ("foncier.dvf_ligne", "foncier.dvf_mutation"):
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                cur.execute(f"SELECT 1 FROM {table} LIMIT 1")
            cnx.rollback()
        cur.execute("SELECT column_name FROM information_schema.columns WHERE table_schema = 'diffusion' AND table_name LIKE 'dvf%'")
        colonnes = {r[0] for r in cur.fetchall()}
    assert not colonnes & {"id_mutation", "valeur", "valeur_fonciere", "date_mutation", "id_parcelle", "parcelle_ref"}


def test_api_prix(client):
    r = client.get("/foncier/prix", params={"niveau": "commune", "typologie": "appartement_ancien"}).json()
    assert r["seuil_ventes"] == 5 and all(g["nb"] >= 5 and g["annee"] is None for g in r["groupes"])
    grenoble = next(g for g in r["groupes"] if g["code"] == "38185")
    assert grenoble["libelle"] == "Grenoble" and 1000 < grenoble["prix_m2_median"] < 6000
    serie = client.get("/foncier/prix", params={"niveau": "metropole", "typologie": "maison", "toutes_annees": "true"}).json()
    assert {g["annee"] for g in serie["groupes"]} == {None, 2021, 2022, 2023, 2024, 2025}


@pytest.mark.parametrize("params", [{"niveau": "parcelle"}, {"typologie": "bureau"}, {"code": "38185;--"}, {"annee": 1990}])
def test_api_prix_refuse(client, params):
    assert client.get("/foncier/prix", params=params).status_code == 422


def test_potentiel_par_defaut(client):
    r = client.get("/foncier/potentiel").json()
    assert r["parametres"]["surface_min"] == 400 and r["parametres"]["bati_max"] == 5
    assert r["total"]["nb"] > 0 and r["total"]["nb"] == sum(c["nb"] for c in r["communes"])
    assert "à vérifier" in r["avertissement"]
    # Des seuils plus stricts ne peuvent que réduire le nombre de parcelles.
    strict = client.get("/foncier/potentiel", params={"surface_min": 1000, "bati_max": 0, "pente_max": 10}).json()
    assert strict["total"]["nb"] < r["total"]["nb"]
    large = client.get("/foncier/potentiel", params={"surface_min": 150, "bati_max": 29, "pente_max": 100,
                                                      "zones": ["U", "AUc", "AUs"], "exclure": []}).json()
    assert large["total"]["nb"] > r["total"]["nb"]


def test_potentiel_respecte_les_seuils(client):
    r = client.get("/foncier/potentiel/parcelles", params={"insee": "38229"}).json()
    assert r["features"]
    for f in r["features"]:
        p = f["properties"]
        assert p["surface_m2"] >= 400 and p["bati_pct"] <= 5 and p["typezone"] in ("U", "AUc")
        assert p["largeur_m"] >= 10 and not p["entoure"]
        assert p["pente_inconnue"] or p["pente_pct"] <= 20
        assert not p["emplacement_reserve"]


@pytest.mark.parametrize("params", [{"surface_min": 10}, {"bati_max": 50}, {"zones": "A"}, {"exclure": "tout"}])
def test_potentiel_refuse(client, params):
    assert client.get("/foncier/potentiel", params=params).status_code == 422


def test_secteurs(client):
    r = client.post("/foncier/secteurs", json={"secteurs": [{"nom": "Centre", "geometrie": CENTRE}]})
    assert r.status_code == 200
    s = r.json()["secteurs"][0]
    assert 25 < s["surface_ha"] < 45
    assert s["bati"]["nb"] > 100 and s["zonage"]
    assert s["prix"] and all(p["nb"] >= 5 and p["prix_m2_median"] % 10 == 0 for p in s["prix"])


@pytest.mark.parametrize("geometrie,attendu", [(MINUSCULE, "1 ha"), (NOEUD, "invalide")])
def test_secteur_refuse(client, geometrie, attendu):
    r = client.post("/foncier/secteurs", json={"secteurs": [{"nom": "S", "geometrie": geometrie}]})
    assert r.status_code == 422 and attendu in r.json()["detail"]


def test_secteur_hors_zone_ou_mal_forme(client):
    loin = {"type": "Polygon", "coordinates": [[[2.3, 48.8], [2.4, 48.8], [2.4, 48.9], [2.3, 48.8]]]}
    assert client.post("/foncier/secteurs", json={"secteurs": [{"nom": "Paris", "geometrie": loin}]}).status_code == 422
    point = {"type": "Point", "coordinates": [5.72, 45.18]}
    assert client.post("/foncier/secteurs", json={"secteurs": [{"nom": "P", "geometrie": point}]}).status_code == 422
    trois = [{"nom": n, "geometrie": CENTRE} for n in "ABC"]
    assert client.post("/foncier/secteurs", json={"secteurs": trois}).status_code == 422
