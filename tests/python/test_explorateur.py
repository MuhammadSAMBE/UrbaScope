"""Espace 1 : fiche parcelle, recherche, droits du rôle lecteur."""
import psycopg
import pytest

IDU = "38185000AB0012"


def test_fiche_parcelle_connue(client):
    r = client.get(f"/parcelles/{IDU}/fiche")
    assert r.status_code == 200
    f = r.json()
    assert f["parcelle"]["commune"] == "Grenoble"
    assert [z["libelle"] for z in f["zones"]] == ["UV"]
    assert float(f["zones"][0]["part"]) == pytest.approx(1, abs=0.01)
    assert any(p["typepsc"] == "05" and p["stypepsc"] == "01" for p in f["prescriptions"])
    assert any(s["categorie"] == "PM1" for s in f["servitudes"])
    assert "sans valeur juridique" in f["mention"]


def test_pas_de_servitude_en_double(client):
    s = client.get(f"/parcelles/{IDU}/fiche").json()["servitudes"]
    cles = [(x["categorie"], x["nomsuplitt"], x["typeass"]) for x in s]
    assert len(cles) == len(set(cles))


def test_parts_de_zones_somment_a_un(admin):
    # Une parcelle entièrement couverte par le PLUi a des parts qui somment à 1 (à 1 % près).
    with admin.cursor() as cur:
        cur.execute("""SELECT count(*) FROM (SELECT idu, sum(part) s FROM foncier.parcelle_zone GROUP BY idu) t
                       WHERE s > 1.01""")
        assert cur.fetchone()[0] == 0
        cur.execute("""SELECT avg(s) FROM (SELECT idu, sum(part) s FROM foncier.parcelle_zone GROUP BY idu) t""")
        assert cur.fetchone()[0] > 0.99


def test_identifiant_mal_forme_refuse(client):
    assert client.get("/parcelles/abc/fiche").status_code == 422
    assert client.get("/parcelles/38185000ZZ9999/fiche").status_code == 404


@pytest.mark.parametrize("q,attendu", [
    ("Grenoble AB 12", IDU), ("38185000AB0012", IDU), ("grenoble ab 0012", IDU),
])
def test_recherche_cadastrale(client, q, attendu):
    r = client.get("/recherche", params={"q": q})
    assert r.status_code == 200
    assert r.json()[0]["code"] == attendu


def test_recherche_commune_sans_accent(client):
    codes = [x["code"] for x in client.get("/recherche", params={"q": "saint egreve"}).json()]
    assert "38382" in codes


def test_recherche_resiste_a_l_injection(client):
    r = client.get("/recherche", params={"q": "'; DROP TABLE foncier.parcelle; --"})
    assert r.status_code == 200


def test_lecteur_ne_lit_pas_les_tables_sources():
    import os
    with psycopg.connect(user="urba_lecteur", password=os.environ["PGPASSWORD"]) as cnx, cnx.cursor() as cur:
        cur.execute("SELECT count(*) FROM diffusion.zone_urba")
        assert cur.fetchone()[0] == 2808
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            cur.execute("SELECT count(*) FROM planif.zone_urba")


def test_legende_et_sources(client):
    leg = client.get("/plui/legende").json()
    assert {z["typezone"] for z in leg["zones"]} <= {"U", "AUc", "AUs", "A", "N"}
    ids = {s["source_id"] for s in client.get("/sources").json()}
    assert {"gpu_plui", "gpu_sup", "etalab_cadastre", "ign_adminexpress"} <= ids


def test_chiffres_accueil_recalcules(client):
    """Les chiffres de l'accueil viennent de la base, pas d'une valeur écrite dans l'interface."""
    c = client.get("/chiffres").json()
    assert c["communes"] == 49
    assert c["parcelles"] > 100_000
    assert c["zones"] > 0 and c["prescriptions"] > 0
    assert 0 < c["parcelles_regle_modifiee"] < c["parcelles"]
    assert c["version_avant"] < c["version_apres"]
