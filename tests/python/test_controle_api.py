"""Routes /controle : bilan, filtres, exports, migration."""
import pytest


def test_jeux(client):
    jeux = {j["jeu"] for j in client.get("/controle/jeux").json()}
    assert {"plui", "migration", "test_erreurs"} <= jeux


def test_regles_avec_lien_au_standard(client):
    r = client.get("/controle/regles").json()
    assert r["standard"]["nom"] == "Standard CNIG PLU v2024 rev. 2025-06"
    z05 = next(x for x in r["regles"] if x["code"] == "Z05")
    assert z05["page"] == 42 and z05["lien"].endswith("#page=42")


def test_filtres(client):
    r = client.get("/controle/anomalies", params={"jeu": "plui", "regle": "Z05"}).json()
    assert r["total"] == 3 and all(a["regle"] == "Z05" and a["bbox"] for a in r["anomalies"])
    r = client.get("/controle/anomalies", params={"jeu": "plui", "gravite": "information", "limite": 500}).json()
    assert r["total"] > 0 and {a["gravite"] for a in r["anomalies"]} == {"information"}
    r = client.get("/controle/anomalies", params={"jeu": "plui", "insee": "38529", "limite": 500}).json()
    assert all(a["insee"] == "38529" for a in r["anomalies"])


@pytest.mark.parametrize("params", [{"jeu": "autre"}, {"regle": "Z05; DROP"}, {"gravite": "grave"},
                                    {"insee": "Grenoble"}, {"limite": 10000}])
def test_parametres_refuses(client, params):
    assert client.get("/controle/anomalies", params=params).status_code == 422


def test_anomalie_geojson(client):
    premiere = client.get("/controle/anomalies", params={"jeu": "plui", "regle": "Z04"}).json()["anomalies"][0]
    r = client.get(f"/controle/anomalies/{premiere['id']}").json()
    assert r["geometrie"]["type"] in ("Polygon", "MultiPolygon") and r["page_standard"] == 42
    assert client.get("/controle/anomalies/0").status_code == 404


def test_export_csv(client):
    r = client.get("/controle/export.csv", params={"jeu": "test_erreurs"})
    assert r.status_code == 200 and "attachment" in r.headers["content-disposition"]
    lignes = r.content.decode("utf-8-sig").splitlines()
    assert lignes[0].startswith("id;jeu;regle;gravite")
    assert len(lignes) == 1 + 46


def test_export_gpkg(client, tmp_path):
    from osgeo import ogr
    r = client.get("/controle/export.gpkg", params={"jeu": "test_erreurs"})
    assert r.status_code == 200
    chemin = tmp_path / "a.gpkg"
    chemin.write_bytes(r.content)
    ds = ogr.Open(str(chemin))
    total = sum(ds.GetLayer(i).GetFeatureCount() for i in range(ds.GetLayerCount()))
    assert total == 46
    assert ds.GetLayerByName("anomalie_surface").GetSpatialRef().GetAuthorityCode(None) == "2154"


def test_migration(client):
    r = client.get("/controle/migration").json()
    traitements = {x["regle"]: x["traitement"] for x in r["bilan"]}
    assert traitements["M01"] == "automatique" and traitements["M14"] == "ambigu"
    comparaison = {x["regle"]: (x["avant"], x["apres"]) for x in r["comparaison"]}
    assert comparaison["Z06"][1] == 0 and comparaison["Z06"][0] == 2808
    assert comparaison["Z04"] == (1, 1)
    j = client.get("/controle/migration/journal", params={"regle": "M14", "limite": 5}).json()
    assert j["total"] == 586 and j["journal"][0]["proposition"].startswith("18-15")
