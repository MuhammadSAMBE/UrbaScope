"""Espace 4 : autorisations d'urbanisme de Sitadel, filtrées sur les 49 communes."""
from __future__ import annotations

import csv

from .commun import BRUT, connexion, enregistrer_source, journal, log, telecharger

DIDO = "https://data.statistiques.developpement-durable.gouv.fr/dido/api/v1/datafiles"
MILLESIME = "2026-11"
# Colonnes demandées à l'API. Les colonnes du demandeur (DENOM_DEM, SIREN_DEM, SIRET_DEM, CODPOST_DEM,
# LOCALITE_DEM), le numéro de dossier et l'adresse ne sont jamais demandés.
COMMUNES_ETAT = ["COMM", "DATE_REELLE_AUTORISATION", "AN_DEPOT", "SEC_CADASTRE1", "NUM_CADASTRE1", "SUPERFICIE_TERRAIN", "ZONE_OP"]
FICHIERS = {
    "logements": ("8b35affb-55fc-4c1f-915b-7750f974446a", "TYPE_DAU", "ETAT_DAU",
                  ["DATE_REELLE_DOC", "DATE_REELLE_DAACT", "NATURE_PROJET_DECLAREE", "DESTINATION_PRINCIPALE", "NB_LGT_TOT_CREES",
                   "NB_LGT_IND_CREES", "NB_LGT_COL_CREES", "SURF_HAB_CREEE", "SURF_LOC_CREEE"]),
    "locaux": ("f8f0700f-806c-40a7-83b1-f21cf507e7c4", "TYPE_DAU", "ETAT_DAU",
               ["DATE_REELLE_DOC", "DATE_REELLE_DAACT", "NATURE_PROJET_DECLAREE", "DESTINATION_PRINCIPALE",
                "SURF_HAB_CREEE", "SURF_LOC_CREEE"]),
    "amenager": ("96883f50-538b-41f9-a059-c6eb97e6a23a", None, "ETAT_PA", ["DATE_REELLE_DOC", "DATE_REELLE_DAACT"]),
    "demolir": ("1a9a2f0c-56fe-4e69-84a7-fbbda2121f02", None, "ETAT_PD", []),
}
# Colonne de la table ads.sitadel pour chaque colonne Sitadel.
CIBLE = {
    "COMM": "insee", "DATE_REELLE_AUTORISATION": "date_autorisation", "AN_DEPOT": "an_depot", "SEC_CADASTRE1": "section",
    "NUM_CADASTRE1": "numero", "SUPERFICIE_TERRAIN": "superficie_terrain", "ZONE_OP": "zone_op", "DATE_REELLE_DOC": "date_chantier",
    "DATE_REELLE_DAACT": "date_achevement", "NATURE_PROJET_DECLAREE": "nature_projet", "DESTINATION_PRINCIPALE": "destination",
    "NB_LGT_TOT_CREES": "nb_lgt", "NB_LGT_IND_CREES": "nb_lgt_ind", "NB_LGT_COL_CREES": "nb_lgt_col",
    "SURF_HAB_CREEE": "surf_hab_creee", "SURF_LOC_CREEE": "surf_loc_creee", "TYPE_DAU": "type_dau",
    "ETAT_DAU": "etat", "ETAT_PA": "etat", "ETAT_PD": "etat",
}


def sitadel() -> None:
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="sdes_sitadel", theme="Droit des sols",
                           nom="Sitadel, listes des autorisations d'urbanisme (logements, locaux, aménager, démolir)",
                           producteur="SDES", url=f"{DIDO}/<rid>/csv (API DiDo)", licence="Licence Ouverte 2.0",
                           version=f"millésime {MILLESIME}", format="CSV filtré par l'API",
                           remarque="Sans demandeur, numéro de dossier ni adresse. Référence cadastrale utilisée pour localiser, non diffusée.")
        cnx.commit()
        with journal(cnx, "sdes_sitadel") as etat:
            with cnx.cursor() as cur:
                cur.execute("SELECT string_agg(insee, ',' ORDER BY insee) FROM ref.commune")
                communes = cur.fetchone()[0]
                cur.execute("TRUNCATE ads.sitadel RESTART IDENTITY")
            total = 0
            for nom, (rid, col_type, col_etat, autres) in FICHIERS.items():
                colonnes = COMMUNES_ETAT + [c for c in (col_type, col_etat) if c] + autres
                f = telecharger(f"{DIDO}/{rid}/csv", BRUT / "sitadel" / f"{nom}_{MILLESIME}.csv", max_age_jours=30, params={
                    "millesime": MILLESIME, "withColumnName": "true", "withColumnDescription": "false",
                    "DEP_CODE": "eq:38", "COMM": f"in:{communes}", "columns": ",".join(colonnes)})
                with f.open(encoding="utf-8-sig") as g:
                    lignes = list(csv.DictReader(g, delimiter=";"))
                cibles = [CIBLE[c] for c in colonnes]
                type_fixe = {"amenager": "PA", "demolir": "PD"}.get(nom)
                with cnx.cursor() as cur:
                    with cur.copy(f"COPY ads.sitadel (fichier, {', '.join(cibles)}{', type_dau' if type_fixe else ''}) FROM STDIN") as cp:
                        for ligne in lignes:
                            valeurs = [ligne[c] if ligne[c] not in ("", "NA") else None for c in colonnes]
                            cp.write_row([nom, *valeurs, *([type_fixe] if type_fixe else [])])
                cnx.commit()
                total += len(lignes)
                log.info("Sitadel %s : %d autorisations", nom, len(lignes))
            etat["lignes"] = total


# Délais d'instruction de droit commun, code de l'urbanisme, article R423-23.
DELAI_MOIS = {"DP": 1, "PCMI": 2, "PD": 2, "PC": 3, "PA": 3}
# Consultations déclenchées par une servitude de la parcelle. Seules AC1 et AC4 majorent le délai
# d'un mois (abords de monument historique, site patrimonial remarquable : article R423-24).
CONSULTATIONS = {
    "ac1": ("Architecte des Bâtiments de France", "abords d'un monument historique (AC1)", True),
    "ac4": ("Architecte des Bâtiments de France", "site patrimonial remarquable (AC4)", True),
    "ac2": ("Architecte des Bâtiments de France", "site inscrit ou classé (AC2)", False),
    "pm1": ("Service de prévention des risques", "plan de prévention des risques naturels (PM1)", False),
    "pm3": ("Service de prévention des risques", "plan de prévention des risques technologiques (PM3)", False),
    "i4": ("Gestionnaire du réseau électrique", "ligne électrique (I4)", False),
    "t1": ("Gestionnaire du réseau ferré", "voie ferrée (T1)", False),
}
PART_TYPES = [("DP", 0.45), ("PCMI", 0.2), ("PC", 0.2), ("PA", 0.05), ("PD", 0.1)]
NB_DOSSIERS = 400
GRAINE = 2026


def _objet(alea, type_dau: str) -> tuple[str, int | None, int | None]:
    if type_dau == "PCMI":
        s = alea.randrange(80, 220, 5)
        return f"Construction d'une maison individuelle de {s} m² de surface de plancher", s, 1
    if type_dau == "PC":
        if alea.random() < 0.6:
            n = alea.randrange(4, 60)
            return f"Construction d'un immeuble de {n} logements", n * 65, n
        s = alea.randrange(200, 3000, 50)
        return f"Construction d'un bâtiment d'activité de {s} m² de surface de plancher", s, 0
    if type_dau == "PA":
        n = alea.randrange(3, 25)
        return f"Lotissement de {n} lots à bâtir", None, None
    if type_dau == "PD":
        s = alea.randrange(40, 1500, 10)
        return f"Démolition d'un bâtiment de {s} m²", None, None
    return alea.choice([
        ("Pose de panneaux photovoltaïques en toiture", None, None),
        ("Ravalement de façade", None, None),
        ("Remplacement des menuiseries extérieures", None, None),
        (f"Construction d'un abri de jardin de {alea.randrange(5, 20)} m²", None, None),
        ("Division foncière en vue de construire", None, None),
        ("Création d'une piscine non couverte", None, None),
    ])


def _plus_mois(d, mois: int):
    import calendar
    m = d.month - 1 + mois
    an, m = d.year + m // 12, m % 12 + 1
    return d.replace(year=an, month=m, day=min(d.day, calendar.monthrange(an, m)[1]))


def dossiers_fictifs(reference=None) -> None:
    """Génère des dossiers d'instruction fictifs, reproductibles (graine fixe), sur des parcelles réelles."""
    import datetime as dt
    import random
    alea = random.Random(GRAINE)
    ref = reference or dt.date.today()
    with connexion() as cnx, cnx.cursor() as cur:
        cur.execute("""SELECT p.idu, p.insee, coalesce(array_agg(DISTINCT s.suptype) FILTER (WHERE s.suptype IS NOT NULL), '{}')
                       FROM (SELECT idu, insee FROM foncier.parcelle_indicateur ORDER BY md5(idu || %s) LIMIT %s) p
                       LEFT JOIN foncier.parcelle_servitude ps ON ps.idu = p.idu
                       LEFT JOIN planif.servitude s ON s.gid = ps.gid AND s.geom_type = ps.geom_type
                       GROUP BY p.idu, p.insee ORDER BY p.idu""", (str(GRAINE), NB_DOSSIERS))
        parcelles = cur.fetchall()
        alea.shuffle(parcelles)
        cur.execute("TRUNCATE ads.dossier RESTART IDENTITY CASCADE")
        compteur: dict[tuple, int] = {}
        for idu, insee, servitudes in parcelles:
            type_dau = alea.choices([t for t, _ in PART_TYPES], [p for _, p in PART_TYPES])[0]
            objet, surface, logements = _objet(alea, type_dau)
            depot = ref - dt.timedelta(days=alea.randint(1, 300))
            evts = [(depot, "dépôt", "Dépôt du dossier en mairie")]
            complet = depot
            statut = None
            if alea.random() < 0.3:
                demande = depot + dt.timedelta(days=alea.randint(7, 30))
                if demande <= ref:
                    evts.append((demande, "demande de pièces", "Demande de pièces complémentaires"))
                    recues = demande + dt.timedelta(days=alea.randint(10, 90))
                    if recues <= ref:
                        evts.append((recues, "pièces reçues", "Réception des pièces complémentaires"))
                        complet = recues
                    else:
                        complet, statut = None, "incomplet"
            # Un permis de démolir ne consulte que l'ABF.
            consultations = [CONSULTATIONS[s] for s in sorted(servitudes) if s in CONSULTATIONS and (type_dau != "PD" or s in ("ac1", "ac4"))]
            consultations = list(dict.fromkeys(consultations))
            majoration = 1 if any(c[2] for c in consultations) else 0
            motif = next((c[1] for c in consultations if c[2]), None)
            delai = DELAI_MOIS[type_dau]
            limite = _plus_mois(complet, delai + majoration) if complet else None
            if complet and complet <= ref:
                evts.append((complet, "dossier complet", f"Dossier complet, délai de {delai + majoration} mois"))
            lignes_consult = []
            avis_en_attente = False
            for service, motif_c, _ in consultations if complet else []:
                envoi = complet + dt.timedelta(days=alea.randint(2, 10))
                if envoi > ref:
                    continue
                avis_date = envoi + dt.timedelta(days=alea.randint(10, 50))
                avis = alea.choices(["favorable", "favorable avec prescriptions", "défavorable"], [0.6, 0.3, 0.1])[0] if avis_date <= ref else None
                avis_en_attente |= avis is None
                evts.append((envoi, "consultation", f"Consultation : {service}, {motif_c}"))
                if avis:
                    evts.append((avis_date, "avis", f"Avis {avis} : {service}"))
                lignes_consult.append((service, motif_c, envoi, avis_date if avis else None, avis))
            decision = date_decision = None
            if complet and statut is None:
                jours = (limite - complet).days
                quand = complet + dt.timedelta(days=int(jours * alea.uniform(0.5, 1.0)))
                if alea.random() < 0.05:
                    quand, decision = limite, "accord tacite"
                if quand <= ref and not avis_en_attente:
                    if decision is None:
                        refus = any(c[4] == "défavorable" for c in lignes_consult)
                        decision = "refus" if refus or alea.random() < 0.07 else alea.choices(
                            ["accord", "accord avec prescriptions"], [0.75, 0.25])[0]
                    date_decision, statut = quand, "décidé"
                    evts.append((quand, "décision", f"Décision : {decision}"))
                else:
                    decision = None
                    statut = "en consultation" if avis_en_attente else "en instruction"
            statut = statut or "déposé"
            an = depot.strftime("%y")
            prefixe = "PC" if type_dau == "PCMI" else type_dau
            cle = (prefixe, insee, an)
            compteur[cle] = compteur.get(cle, 0) + 1
            # Format réel « PC 038 185 26 00001 » ; la lettre X marque un numéro fictif.
            numero = f"{prefixe} 038 {insee[2:]} {an} X{compteur[cle]:04d}"
            cur.execute("""INSERT INTO ads.dossier (numero, type_dau, idu, insee, objet, surface_plancher, nb_logements, date_depot,
                               date_complet, delai_mois, majoration_mois, motif_majoration, date_limite, statut, decision,
                               date_decision, date_reference)
                           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
                        (numero, type_dau, idu, insee, objet, surface, logements, depot, complet if complet and complet <= ref else None,
                         delai, majoration, motif, limite, statut, decision, date_decision, ref))
            ident = cur.fetchone()[0]
            cur.executemany("INSERT INTO ads.evenement (dossier_id, date_evenement, etape, libelle) VALUES (%s, %s, %s, %s)",
                            [(ident, d, e, lib) for d, e, lib in sorted(evts, key=lambda x: x[0])])
            cur.executemany("INSERT INTO ads.consultation (dossier_id, service, motif, date_envoi, date_avis, avis) VALUES (%s, %s, %s, %s, %s, %s)",
                            [(ident, *c) for c in lignes_consult])
        cnx.commit()
        cur.execute("SELECT statut, count(*) FROM ads.dossier GROUP BY 1 ORDER BY 1")
        log.info("dossiers fictifs : %s", ", ".join(f"{s} {n}" for s, n in cur.fetchall()))
