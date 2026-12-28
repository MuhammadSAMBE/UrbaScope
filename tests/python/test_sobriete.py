"""Espace 5 : consommation d'espaces du Cerema, trajectoire indicative, recensement."""
import pytest


def test_flux_annuels_redonnent_les_totaux_du_cerema(admin):
    with admin.cursor() as cur:
        cur.execute("""SELECT count(*) FROM foncier.conso_commune c JOIN (
                         SELECT insee, sum(surface_m2) FILTER (WHERE annee < 2021) AS a, sum(surface_m2) FILTER (WHERE annee >= 2021) AS b
                         FROM foncier.conso_flux GROUP BY insee) f USING (insee)
                       WHERE abs(f.a - c.naf11art21_m2) > 1 OR abs(f.b - c.naf21art25_m2) > 1""")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT count(*), count(DISTINCT annee), min(annee), max(annee) FROM foncier.conso_flux")
        assert cur.fetchone() == (49 * 14 * 6, 14, 2011, 2024)


def test_surfaces_en_m2(admin):
    """Le dictionnaire annonce des hectares ; la part publiée par le Cerema ne se retrouve qu'avec des m²."""
    with admin.cursor() as cur:
        cur.execute("""SELECT max(abs(100 * naf11art25_m2 / surface_commune_m2 - part_consommee_1125_pct)),
                              round(sum(surface_commune_m2) / 1e6) FROM foncier.conso_commune""")
        ecart, km2 = cur.fetchone()
    assert ecart < 0.06 and 530 < km2 < 560


def test_recensement_complet(admin):
    with admin.cursor() as cur:
        cur.execute("""SELECT count(DISTINCT insee), count(*) FILTER (WHERE annee IN (2012, 2023)) FROM obs.rp_serie""")
        assert cur.fetchone() == (49, 49 * 2 * 5)
        # Le parc total est la somme des résidences principales, secondaires et des logements vacants.
        cur.execute("""SELECT max(abs(t.valeur - p.s)) FROM obs.rp_serie t JOIN (
                         SELECT insee, annee, sum(valeur) AS s FROM obs.rp_serie WHERE mesure <> 'logements' AND mesure <> 'population'
                         GROUP BY insee, annee) p USING (insee, annee) WHERE t.mesure = 'logements'""")
        assert cur.fetchone()[0] < 1


def test_trajectoire_indicative(client):
    r = client.get("/sobriete/communes").json()
    assert len(r["communes"]) == 49 and "SRADDET" in r["methode"]
    for c in r["communes"]:
        assert c["enveloppe_ha"] == pytest.approx(max(c["ref_2011_2021_ha"] / 2, 1), abs=0.01)
        assert c["garantie_1ha"] == (c["ref_2011_2021_ha"] / 2 < 1)
    m = r["metropole"]
    assert m["enveloppe_ha"] == pytest.approx(m["ref_2011_2021_ha"] / 2, abs=0.01)
    assert m["somme_enveloppes_communales_ha"] >= m["enveloppe_ha"]
    assert m["communes_au_dela"] == sum(c["part_enveloppe_pct"] >= 100 for c in r["communes"])


def test_flux_metropole_et_commune(client):
    metro = client.get("/sobriete/annuel").json()["flux"]
    meylan = client.get("/sobriete/annuel", params={"insee": "38229"}).json()["flux"]
    assert len(metro) == len(meylan) == 14 * 6
    assert sum(f["surface_ha"] for f in metro) > sum(f["surface_ha"] for f in meylan) > 0


@pytest.mark.parametrize("insee,code", [("75056", 404), ("381", 422), ("38A85", 422)])
def test_flux_refus(client, insee, code):
    assert client.get("/sobriete/annuel", params={"insee": insee}).status_code == code


def test_textes_dates_et_sources(client):
    t = client.get("/sobriete/textes").json()
    assert t["verifie_le"] == "2026-12-28"
    assert all(x["lien"].startswith("https://") and x["statut"] for x in t["textes"])
    assert any("2021-1104" in x["texte"] and "191" in x["texte"] for x in t["textes"])
