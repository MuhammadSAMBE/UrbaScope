"""Volet droit de l'urbanisme : faits d'une parcelle rendus par l'API (blocs A à E)."""
import json

# Parcelle de la collégiale Saint-André à Grenoble : SPR, monument, site inscrit, PPRI.
SAINT_ANDRE = "38185000BE0070"


def test_regles_plui(client):
    f = client.get("/droit/parcelles/38229000AK0276").json()
    assert f["regles"]["zones"], "au moins une zone du PLUi"
    assert "sans valeur juridique" in f["mention"]


def test_servitudes_plusieurs(client):
    s = client.get(f"/droit/parcelles/{SAINT_ANDRE}").json()["servitudes"]
    cats = {t["categorie"] for t in s["touchees"] if not t["geometrie_fictive"]}
    assert {"AC1", "AC2", "AC4", "PM1"} <= cats
    ac2 = next(t for t in s["touchees"] if t["categorie"] == "AC2")
    assert ac2["protection"] == "inscrit"
    assert ac2["gestionnaire"]
    assert ac2["actes"] and ac2["actes"][0]["url"].startswith("https://data.geopf.fr/annexes/gpu/documents/")
    assert all(0 < t["part"] <= 1 for t in s["touchees"])


def test_servitude_geometrie_fictive(client):
    s = client.get(f"/droit/parcelles/{SAINT_ANDRE}").json()["servitudes"]
    # L'assiette A4 couvre tout le département : elle ne dit pas si la parcelle est riveraine.
    assert any(t["categorie"] == "A4" and t["geometrie_fictive"] for t in s["touchees"])


def test_categories_absentes(client):
    s = client.get(f"/droit/parcelles/{SAINT_ANDRE}").json()["servitudes"]
    absentes = {a["code"] for a in s["absentes"]}
    assert "PT3" in absentes
    assert not absentes & {t["categorie"] for t in s["touchees"]}


def test_aucune_coordonnee_de_gestionnaire(client, admin):
    texte = json.dumps(client.get(f"/droit/parcelles/{SAINT_ANDRE}").json())
    for cle in ("courriel", "numtel", "nomcorres"):
        assert cle not in texte
    with admin.cursor() as cur:
        cur.execute("""SELECT column_name FROM information_schema.columns
                       WHERE table_schema = 'planif' AND table_name = 'sup_gestionnaire'""")
        assert {r[0] for r in cur.fetchall()} == {"partition", "idgest", "nomgest"}


def test_liste_1a1(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT count(*), count(references_texte), count(services) FROM ref.sup_categorie")
        n, refs, serv = cur.fetchone()
    assert n == 28 and refs == 28 and serv >= 27


def test_preemption_dpu_par_le_zonage(client):
    p = client.get("/droit/parcelles/38229000AK0276").json()["preemption"]
    dpu = next(s for s in p["statuts"] if s["type"] == "dpu")
    assert dpu["statut"] == "oui" and dpu["methode"] == "zonage"
    assert any(d["type"] == "DPU" and d["insee"] is None for d in p["deliberations"])
    assert p["planches"] and all(k["statut"] in ("calée", "non calée") for k in p["planches"])


def test_preemption_pas_de_zad_dans_les_communes_pilotes(admin):
    # La notice 5A ne cite aucune ZAD à Grenoble, Meylan ou Vaulnaveys-le-Haut.
    with admin.cursor() as cur:
        cur.execute("""SELECT count(*) FROM foncier.parcelle_preemption
                       WHERE type = 'zad' AND statut = 'oui' AND left(idu, 5) IN ('38185', '38229', '38529')""")
        assert cur.fetchone()[0] == 0
        cur.execute("SELECT count(*) FROM foncier.preemption_perimetre WHERE type = 'zad'")
        assert cur.fetchone()[0] == 1


def test_preemption_planches_calees(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT count(*), max(erreur_p90_m) FROM foncier.preemption_planche WHERE statut = 'calée'")
        n, p90 = cur.fetchone()
    assert n >= 200 and p90 < 2


def test_risques_pprt_et_taxe(client):
    r = client.get("/droit/parcelles/38200000BC0013").json()["risques"]
    assert any(z["typereg"] == "04" for z in r["pprt"])
    assert r["commune"]["sismicite_code"] == "4"
    assert r["taxe"]["taux_departemental"] == 2.5 and r["taxe"]["taux_communal"] >= 1
    assert r["valeur_forfaitaire"]["euros_m2"] == 892



def test_pprn_zonage_charge(admin):
    # Trois plans couvrent Grenoble et Meylan ; chacun relie une enveloppe PM1 des SUP.
    with admin.cursor() as cur:
        cur.execute("""SELECT count(DISTINCT z.id_gaspar), count(*) FILTER (WHERE z.typereg NOT IN ('01', '02', '03'))
                       FROM planif.pprn_zone z JOIN planif.pprn_plan p USING (id_gaspar)""")
        assert cur.fetchone() == (3, 0)
        cur.execute("SELECT count(*) FROM (SELECT 1 FROM foncier.parcelle_pprn WHERE typereg = '00' GROUP BY idu, id_gaspar HAVING count(*) > 1) x")
        assert cur.fetchone()[0] == 0


def test_pprn_parcelle_en_limite(client):
    # Grenoble AB 13 : dans la zone Bi3 de l'Isère amont, en limite de la zone RC5 du Drac aval.
    z = client.get("/droit/parcelles/38185000AB0013").json()["risques"]["pprn"]
    isere = [x for x in z if x["id_gaspar"] == "38DDT20040028" and x["present"]]
    drac = {x["typereg"] for x in z if x["id_gaspar"] == "38DDT20190003" and x["present"]}
    assert [x["codes"] for x in isere] == ["Bi3"] and isere[0]["tolerance_m"] == 12.5
    assert drac == {"00", "03"}


def test_taxe_par_section(admin):
    # Trois sections de Grenoble ont un taux majoré de 17 % sans numéro de parcelle.
    with admin.cursor() as cur:
        cur.execute("SELECT count(*), min(taux_communal) FROM foncier.parcelle_ta WHERE origine = 'section'")
        n, t = cur.fetchone()
    assert n > 0 and t == 17


def test_argile_classes(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT array_agg(DISTINCT classe ORDER BY classe) FROM planif.argile")
        assert cur.fetchone()[0] == [1, 2, 3]


def test_autorisations_sitadel_agregees(client):
    a = client.get(f"/droit/parcelles/{SAINT_ANDRE}").json()["autorisations"]
    assert a["fenetre_m"] == 600 and a["sitadel"]
    # Décision 013 : aucune colonne nominative ni adresse, seulement des comptes par type.
    assert set(a["sitadel"][0]) == {"fichier", "type_dau", "annee", "nb", "nb_annule", "nb_lgt"}
    assert {x["type_dau"] for x in a["sitadel"]} <= {"PC", "DP", "PA", "PD"}


def test_evolution_zone_changee(client):
    e = client.get("/droit/parcelles/38421000BC0265").json()["evolution"]
    assert e["versions"] == {"avant": "20260305", "apres": "20260915"}
    z = next(c for c in e["changements"] if c["nature"] == "zone")
    assert z["avant"].startswith("UZ1") and z["apres"].startswith("AUCRU10")
    assert {c["typepsc"] for c in e["changements"] if c["nature"] == "ajout"} >= {"07", "17"}


def test_evolution_seuil_et_retrace(admin):
    with admin.cursor() as cur:
        # Aucun écart retenu sous le seuil de 1 m² (ou 1 m pour une ligne).
        cur.execute("""SELECT count(*) FROM foncier.parcelle_evolution_ecart
                       WHERE abs(coalesce(mesure_apres, 0) - coalesce(mesure_avant, 0)) < 1""")
        assert cur.fetchone()[0] == 0
        # Un objet seulement retracé (mêmes attributs, sommets réécrits) ne donne aucun changement.
        cur.execute("""SELECT count(*) FROM planif.plui_version_attribut
                       WHERE (libelle_avant, url_avant) IS NOT DISTINCT FROM (libelle_apres, url_apres)
                         AND nature <> 'correction'""")
        assert cur.fetchone()[0] == 0


def test_evolution_commune(client):
    c = client.get("/droit/communes/38421/evolution").json()
    regle = [p for p in c["parcelles"] if p["change_regle"]]
    assert regle and "38421000BC0265" in {p["idu"] for p in regle}
    # Les corrections d'écriture sont listées à part et ne comptent pas comme règle changée.
    assert all(set(p["natures"]) <= {"correction", "pièce"} for p in c["parcelles"] if not p["change_regle"])


def test_regles_generales_couvrent_tout(admin):
    # web/src/donnees/droit.ts (regleGenerale) ne compte pas ces règles dans l'avis : elles couvrent chaque parcelle.
    # L'OAP qualité de l'air, même code 18-05, est exclue de la mesure comme de la règle.
    with admin.cursor() as cur:
        cur.execute("""SELECT x.typepsc || '-' || x.stypepsc, count(DISTINCT p.idu)::float / (SELECT count(*) FROM foncier.parcelle)
                       FROM foncier.parcelle p JOIN planif.prescription_surf x
                         ON x.geom && p.geom AND ST_Intersects(x.geom, ST_PointOnSurface(p.geom))
                       WHERE (x.typepsc, x.stypepsc) IN (('18', '05'), ('44', '00'))
                         AND x.libelle NOT ILIKE '%qualité de l%air%' GROUP BY 1""")
        parts = dict(cur.fetchall())
    assert set(parts) == {"18-05", "44-00"} and all(v >= 0.999 for v in parts.values()), parts
