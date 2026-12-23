"""Contrôle CNIG : jeu propre, jeu à une erreur par règle, résultats sur le PLUi chargé."""
from pathlib import Path

import pytest

JEU = Path(__file__).resolve().parents[1] / "jeux" / "jeu_controle.sql"

# Objet visé par chaque erreur volontaire de tests/jeux/jeu_controle.sql (couche, gid).
ATTENDU = {
    "Z01": ("ZONE_URBA", 1), "Z02": ("ZONE_URBA", 2), "Z03": ("ZONE_URBA", 3), "Z04": ("ZONE_URBA", 4),
    "Z05": ("ZONE_URBA", None), "Z06": ("ZONE_URBA", 6), "Z07": ("ZONE_URBA", 7), "Z08": ("ZONE_URBA", None),
    "Z09": ("ZONE_URBA", 10), "Z10": ("ZONE_URBA", 11), "Z11": ("ZONE_URBA", 12), "Z12": ("ZONE_URBA", 13),
    "Z13": ("ZONE_URBA", 14), "Z14": ("ZONE_URBA", 15), "Z15": ("ZONE_URBA", 16), "Z16": ("ZONE_URBA", 17),
    "P01": ("PRESCRIPTION_SURF", 1), "P02": ("PRESCRIPTION_SURF", 2), "P03": ("PRESCRIPTION_LIN", 3),
    "P04": ("PRESCRIPTION_SURF", 4), "P05": ("PRESCRIPTION_SURF", 5), "P06": ("PRESCRIPTION_SURF", 6),
    "P07": ("PRESCRIPTION_LIN", 1), "P08": ("PRESCRIPTION_SURF", 8), "P09": ("PRESCRIPTION_SURF", 9),
    "P10": ("PRESCRIPTION_SURF", 10), "P11": ("PRESCRIPTION_SURF", 11), "P12": ("PRESCRIPTION_SURF", 12),
    "P13": ("PRESCRIPTION_PCT", 2),
    "I01": ("INFO_SURF", 1), "I02": ("INFO_SURF", 2), "I03": ("INFO_LIN", 3), "I04": ("INFO_SURF", 4),
    "S01": ("PRESCRIPTION_PCT", None),
}


@pytest.fixture(scope="module")
def jeux(admin):
    with admin.cursor() as cur:
        cur.execute(JEU.read_text(encoding="utf-8"))
        cur.execute("SELECT planif.controler('test_propre', 'jeu_propre')")
        cur.execute("SELECT planif.controler('test_erreurs', 'jeu_erreurs')")
    admin.commit()
    return admin


def anomalies(cnx, jeu):
    with cnx.cursor() as cur:
        cur.execute("SELECT regle, couche, gid FROM planif.anomalie WHERE jeu = %s AND regle <> 'L01'", (jeu,))
        return cur.fetchall()


def test_jeu_propre_sans_anomalie(jeux):
    assert anomalies(jeux, "test_propre") == []


def test_une_anomalie_par_regle(jeux):
    trouvees = anomalies(jeux, "test_erreurs")
    with jeux.cursor() as cur:
        cur.execute("SELECT code FROM planif.regle WHERE code <> 'L01'")
        catalogue = {r[0] for r in cur.fetchall()}
    assert sorted(r for r, _, _ in trouvees) == sorted(catalogue), "chaque règle doit trouver son erreur, une seule fois"


@pytest.mark.parametrize("regle", sorted(ATTENDU))
def test_objet_vise(jeux, regle):
    couche, gid = ATTENDU[regle]
    trouvees = [(c, g) for r, c, g in anomalies(jeux, "test_erreurs") if r == regle]
    assert trouvees == [(couche, gid)]


def test_regles_documentees(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT code FROM planif.regle WHERE page IS NULL OR reference = '' OR libelle = ''")
        assert cur.fetchall() == []
        cur.execute("SELECT count(*) FROM planif.regle WHERE origine = 'interprétation' AND coalesce(explication, '') = ''")
        assert cur.fetchone()[0] == 0


def test_liens(jeux, monkeypatch):
    from etl.python import controler
    monkeypatch.setattr(controler, "_statut", lambda url: "404" if url.endswith("reglement_3.pdf") else "200")
    monkeypatch.setattr(controler, "PAUSE_S", 0)
    try:
        n = controler.verifier_liens(jeux, "test_erreurs", "jeu_erreurs")
        assert n == 1
        with jeux.cursor() as cur:
            cur.execute("SELECT couche, gid FROM planif.anomalie WHERE jeu = 'test_erreurs' AND regle = 'L01'")
            assert cur.fetchall() == [("ZONE_URBA", 3)]
    finally:
        with jeux.cursor() as cur:
            cur.execute("DELETE FROM planif.lien_verifie WHERE url LIKE '%exemple.invalid%'")
            cur.execute("DELETE FROM planif.anomalie WHERE jeu = 'test_erreurs' AND regle = 'L01'")
        jeux.commit()


@pytest.mark.parametrize("nom, prefixe, date, attendu", [
    # Exemples de la page 52 du standard.
    ("44712_rapport_MS2_20041103.pdf", "44712", "20041103", True),
    ("44712_prescription_lin_24_02_1_20041103.pdf", "44712", "20041103", True),
    ("244400189_liste_SUP_97_00_1_20111215.pdf", "244400189", "20111215", True),
    ("200040715_reglement_graphique_20260915.pdf", "200040715", "20260915", True),
    ("200040715_zonage.pdf", "200040715", "20260915", False),
    ("200040715_reglement_20250101.pdf", "200040715", "20260915", False),
])
def test_nom_piece(admin, nom, prefixe, date, attendu):
    with admin.cursor() as cur:
        cur.execute("SELECT planif.nom_piece_conforme(%s, %s, %s)", (nom, prefixe, date))
        assert cur.fetchone()[0] is attendu


@pytest.mark.parametrize("valeur, attendu", [("20260915", True), ("20260230", False), ("2026-09-15", False), ("", False)])
def test_est_date(admin, valeur, attendu):
    with admin.cursor() as cur:
        cur.execute("SELECT planif.est_date(%s)", (valeur,))
        assert cur.fetchone()[0] is attendu


def test_plui_charge(admin):
    """Résultats sur le PLUi du 15/09/2026. À revoir si le GPU publie une nouvelle version."""
    with admin.cursor() as cur:
        cur.execute("SELECT regle, sum(nb) FROM planif.controle_bilan WHERE jeu = 'plui' GROUP BY regle")
        bilan = dict(cur.fetchall())
    if not bilan:
        pytest.skip("contrôle du PLUi non lancé (make controler)")
    assert bilan.get("Z01") is None, "aucune géométrie de zone invalide"
    assert bilan["Z04"] == 1 and bilan["Z05"] == 3
    assert bilan["Z06"] == 2808 and bilan["D06"] == 1
    assert bilan["P03"] > 0
