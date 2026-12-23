"""Migration vers la v2024 rev. 2025-06 : transformations sûres, cas ambigus conservés, source intacte."""
from pathlib import Path

import psycopg
import pytest

JEU = Path(__file__).resolve().parents[1] / "jeux" / "jeu_controle.sql"


@pytest.fixture(scope="module")
def migre(admin):
    with admin.cursor() as cur:
        cur.execute(JEU.read_text(encoding="utf-8"))
        cur.execute("SELECT regle, nb FROM planif.migrer('jeu_erreurs', 'jeu_migre')")
        bilan = dict(cur.fetchall())
    admin.commit()
    yield admin, bilan
    with admin.cursor() as cur:
        cur.execute("DROP SCHEMA IF EXISTS jeu_migre CASCADE")
        cur.execute("DELETE FROM planif.migration_journal WHERE cible = 'jeu_migre'")
    admin.commit()


def valeur(cnx, requete):
    with cnx.cursor() as cur:
        cur.execute(requete)
        return cur.fetchone()


def test_transformations_sures(migre):
    cnx, bilan = migre
    doc = valeur(cnx, "SELECT nomproc, etat, typedoc FROM jeu_migre.doc_urba WHERE idurba = '200040715_PLUI_20260915'")
    assert doc == ("MEC2", "03", "PLUI")
    assert valeur(cnx, "SELECT lib_idzone FROM jeu_migre.zone_urba WHERE gid = 6") == (None,)
    assert bilan["M01"] == 1 and bilan["M03"] == 1


def test_source_intacte(migre):
    cnx, _ = migre
    assert valeur(cnx, "SELECT nomproc FROM jeu_erreurs.doc_urba WHERE idurba = '200040715_PLUI_20260915'") == ("MC2",)
    assert valeur(cnx, "SELECT lib_idzone FROM jeu_erreurs.zone_urba WHERE gid = 6") == ("",)


def test_ambigus_conserves_et_proposes(migre):
    cnx, _ = migre
    assert valeur(cnx, "SELECT nomfic FROM jeu_migre.zone_urba WHERE gid = 13") == ("200040715_reglement_graphique_20260915.pdf",)
    with cnx.cursor() as cur:
        cur.execute("SELECT gid, proposition FROM planif.migration_journal WHERE cible = 'jeu_migre' AND regle = 'M10'")
        assert cur.fetchall() == [(13, None)]  # NOMREG vide dans ce jeu : rien à proposer
        cur.execute("SELECT couche, gid FROM planif.migration_journal WHERE cible = 'jeu_migre' AND regle = 'M15'")
        assert cur.fetchall() == [("PRESCRIPTION_LIN", 3)]
        cur.execute("SELECT typepsc FROM jeu_migre.prescription_lin WHERE gid = 3")
        assert cur.fetchone() == ("37",)


def test_structure_v2024(migre):
    cnx, _ = migre
    with cnx.cursor() as cur:
        cur.execute("""SELECT column_name FROM information_schema.columns
                       WHERE table_schema = 'jeu_migre' AND table_name = 'zone_urba'""")
        colonnes = {r[0] for r in cur.fetchall()}
    assert not colonnes & {"insee", "datappro", "idzone", "destdomi"}
    assert {"formdomi", "destoui", "symbole", "lib_idzone"} <= colonnes


def test_controle_apres_migration(migre):
    cnx, _ = migre
    with cnx.cursor() as cur:
        cur.execute("SELECT regle FROM planif.controler('test_migre', 'jeu_migre')")
        regles = {r[0] for r in cur.fetchall()}
        cur.execute("DELETE FROM planif.anomalie WHERE jeu = 'test_migre'")
        cur.execute("DELETE FROM planif.controle_bilan WHERE jeu = 'test_migre'")
    cnx.commit()
    assert not regles & {"D04", "D05", "D06", "Z06", "P06"}, "règles corrigées par la migration"
    assert {"Z12", "P03", "Z04", "Z05"} <= regles, "les cas ambigus et la géométrie restent signalés"


@pytest.mark.parametrize("cible", ["planif", "jeu_erreurs"])
def test_cible_interdite(admin, cible):
    with pytest.raises(psycopg.errors.RaiseException):
        with admin.cursor() as cur:
            cur.execute("SELECT planif.migrer('jeu_erreurs', %s)", (cible,))
    admin.rollback()
