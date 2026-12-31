"""Mémoire du PLUi : versions retenues, ordres de grandeur, règles lues, histoire d'une parcelle."""
import pytest


def test_quatorze_versions_et_depots_ecartes(client):
    v = client.get("/memoire/versions").json()
    assert len(v) == 14 and v[0]["version"] == "20200528" and v[-1]["version"] == "20260915"
    doubles = {x["version"]: x for x in v if x["depots"] > 1}
    assert set(doubles) == {"20251107", "20260722"}
    # Le premier dépôt du 07/11/2025 porte déjà le zonage publié le 05/03/2026 : la règle « dernier dépôt » est affichée.
    assert "20260305" in doubles["20251107"]["depots_ecartes"][0]["zonage_identique_a"]


@pytest.mark.parametrize("avant, apres, ha", [("20220422", "20221216", 275), ("20240308", "20250115", 282),
                                             ("20250711", "20250926", 247), ("20251107", "20260305", 26),
                                             ("20200528", "20260915", 835)])
def test_ordres_de_grandeur(client, avant, apres, ha):
    r = client.get(f"/memoire/paires/{avant}/{apres}").json()
    assert r["surface_ha"] == pytest.approx(ha, abs=0.5)
    assert sum(c["surface_ha"] for c in r["classes"]) == pytest.approx(r["surface_ha"], abs=0.5)
    assert len(r["morceaux"]["features"]) > 0


def test_zonage_inchange(client):
    r = client.get("/memoire/paires/20210702/20220422").json()
    assert r["surface_ha"] == 0 and r["morceaux"]["features"] == []


@pytest.mark.parametrize("avant, apres, code", [("20221216", "20220422", 422), ("20221216", "20221216", 422),
                                               ("20221215", "20230310", 404), ("2022", "20230310", 422)])
def test_paires_refusees(client, avant, apres, code):
    assert client.get(f"/memoire/paires/{avant}/{apres}").status_code == code


def test_regle_lue_avec_sa_page(client):
    r = {x["libelle"]: x for x in client.get("/memoire/regles").json()}
    assert (r["UD1"]["hauteur_m"], r["UD1"]["page_hauteur"], r["UD1"]["emprise_libre"]) == (13, 13, True)
    assert (r["UD2"]["hauteur_m"], r["UD2"]["emprise_pct"]) == (10, 35)


def test_histoire_parcelle(client):
    h = client.get("/memoire/parcelles/38421000AN0753").json()
    zones = {v["version"]: v["zones"] for v in h["versions"]}
    assert zones["20220422"].startswith("UD1") and zones["20221216"].startswith("UD2")
    assert [(c["avant"], c["apres"], c["classe"]) for c in h["changements"]] == [("20220422", "20221216", "baisse")]
    assert client.get("/memoire/parcelles/abc").status_code == 422
