"""Chargement : effectifs, absence de doublons, codes CNIG."""


def compte(admin, sql):
    with admin.cursor() as cur:
        cur.execute(sql)
        return cur.fetchone()[0]


def test_effectifs_du_plui(admin):
    # Effectifs du flux WFS du 23/12/2026 pour la version du 15/09/2026.
    assert compte(admin, "SELECT count(*) FROM planif.zone_urba") == 2808
    assert compte(admin, "SELECT count(*) FROM planif.prescription_surf") == 10777
    assert compte(admin, "SELECT count(*) FROM planif.doc_urba_com") == 49
    assert compte(admin, "SELECT count(*) FROM ref.commune") == 49
    assert compte(admin, "SELECT count(*) FROM ref.commune WHERE pilote") == 3


def test_pas_de_doublon_apres_rechargement(admin):
    assert compte(admin, "SELECT count(*) - count(DISTINCT gid) FROM planif.zone_urba") == 0
    assert compte(admin, "SELECT count(*) - count(DISTINCT idu) FROM foncier.parcelle") == 0
    assert compte(admin, "SELECT count(*) FROM ref.journal WHERE statut = 'en cours' AND debut < now() - interval '1 hour'") == 0


def test_codes_cnig(admin):
    with admin.cursor() as cur:
        cur.execute("SELECT array_agg(code ORDER BY code) FROM ref.cnig_code WHERE standard = '2024-2025-06' AND liste = 'typezone'")
        assert cur.fetchone()[0] == ["A", "AUc", "AUs", "N", "U"]
    assert compte(admin, "SELECT count(*) FROM ref.cnig_code WHERE standard = '2024-2025-06' AND liste = 'typepsc'") == 169
    assert compte(admin, "SELECT count(*) FROM ref.cnig_code WHERE standard = '2017d' AND liste = 'typepsc'") == 156


def test_chargement_interrompu_note_en_echec(admin):
    """Un chargement tué laisse une ligne « en cours » : le suivant de la même source la clôt."""
    from etl.python.commun import journal
    with admin.cursor() as cur:
        cur.execute("INSERT INTO ref.journal (source_id) VALUES ('test_interrompu') RETURNING id")
        ancien = cur.fetchone()[0]
    admin.commit()
    try:
        with journal(admin, "test_interrompu") as etat:
            etat["lignes"] = 0
        with admin.cursor() as cur:
            cur.execute("SELECT id, statut, message FROM ref.journal WHERE source_id = 'test_interrompu' ORDER BY id")
            lignes = cur.fetchall()
        assert lignes[0][0] == ancien and lignes[0][1] == "échec" and "interrompu" in lignes[0][2]
        assert lignes[1][1] == "succès"
    finally:
        with admin.cursor() as cur:
            cur.execute("DELETE FROM ref.journal WHERE source_id = 'test_interrompu'")
        admin.commit()
