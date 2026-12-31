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


def test_controle_des_versions(client):
    r = client.get("/memoire/controle").json()
    exclues = {x["code"] for x in r["regles"] if not x["gardee"]}
    assert {"D06", "D08", "Z15", "Z16", "P03", "I03", "P11", "S01", "D09", "Z08", "Z12", "L01"} == exclues
    assert not {x["regle"] for x in r["lignes"]} & exclues
    # Janvier 2025 : DATAPPRO porte la date de la modification n°2, pas celle du dépôt ; Z11 touche toutes les zones.
    z11 = next(x for x in r["lignes"] if x["version"] == "20250115" and x["regle"] == "Z11")
    assert z11["restantes"] == z11["apparues"] == 2779
    total = {v: sum(x["restantes"] for x in r["lignes"] if x["version"] == v) for v in ("20250926", "20260915")}
    assert total == {"20250926": 48, "20260915": 45}


def test_annonce_modification3(client):
    r = client.get("/memoire/annonce").json()
    assert (r["avant"], r["apres"]) == ("20250711", "20250926")
    assert {c["nom"] for c in r["communes"]} == {"Grenoble", "Meylan", "Vaulnaveys-le-Haut"}
    statuts = [x["statut"] for x in r["lignes"]]
    assert statuts.count("annonce_retrouve") == 14 and statuts.count("constate_non_annonce") == 2
    # Chaque écart est relu à la main ; les parcelles citées par la notice sont toutes touchées.
    assert all(x["lecture"] for x in r["lignes"] if x["statut"] != "annonce_retrouve")
    assert all(set(x["parcelles"]) == set(x["parcelles_retrouvees"]) for x in r["lignes"])
    ga1 = next(x for x in r["lignes"] if x["point"] == "GA-1")
    assert (ga1["lib_avant"], ga1["lib_apres"], ga1["page"]) == ("UE3", "UE3v1", 184)
    assert ga1["surface_m2"] == pytest.approx(110461, abs=5)


def test_apres_sans_prix_sous_cinq_ventes(client):
    r = client.get("/memoire/apres").json()
    assert {p["version"] for p in r["passages"]} >= {"20221216", "20250115", "20250926"}
    m2 = next(p for p in r["passages"] if p["version"] == "20250115")
    assert m2["effet"] == "2024-07-05" and m2["jours_sitadel"] == 730
    for x in r["lignes"]:
        for p in x["prix"] or []:
            assert p["prix_median"] is None or p["ventes"] >= 5
        # Une fenêtre de moins d'un an n'est pas mesurée.
        if x["jours_dvf"] is None:
            assert x["ventes_avant"] is None and not x["prix"]
    assert 0 < r["sitadel_parcelle_pct"] <= 100
