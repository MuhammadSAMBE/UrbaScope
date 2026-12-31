"""Test du script de comparaison : mêmes chiffres que le calcul PostGIS sur la Métropole, révision retrouvée à Voiron.

Usage (conteneur qgis) : python3 qgis/tester_comparaison.py
Prérequis : archives de la Métropole chargées (make charger ETAPES=memoire), zonages de Voiron extraits (make qgis-exemple).
"""
import subprocess
import sys
from pathlib import Path

ICI = Path(__file__).parent
Z = "/data/raw/plui_memoire"
CAS = [
    # Calcul PostGIS (sql/63_memoire.sql) : 168 morceaux, 274,8 ha.
    ("Métropole, 22/04/2022 au 16/12/2022",
     f"/vsizip/{{{Z}/200040715_PLUi_20220422_975c6edf.zip}}/200040715_PLUi_20220422/Donnees_geographiques/200040715_ZONE_URBA_20220422.shp",
     f"/vsizip/{{{Z}/200040715_PLUi_20221216_5dd80ac2.zip}}/200040715_PLUi_20221216/Donnees_geographiques/200040715_ZONE_URBA_20221216.shp",
     "274.8"),
    # Voiron : la version du 24/04/2024 est une révision (NOMPROC R dans DOC_URBA).
    ("Voiron, 19/04/2023 au 24/04/2024", "/data/raw/plu_38563/zone_urba_20230419.gpkg", "/data/raw/plu_38563/zone_urba_20240424.gpkg", "693.5"),
    # Voiron : zonage identique entre février 2025 et avril 2026.
    ("Voiron, 10/02/2025 au 01/04/2026", "/data/raw/plu_38563/zone_urba_20250210.gpkg", "/data/raw/plu_38563/zone_urba_20260401.gpkg", "0.0"),
]
echecs = 0
for nom, a, b, attendu in CAS:
    sortie = subprocess.run([sys.executable, str(ICI / "lancer_comparaison.py"), a, b, f"/tmp/test_{attendu}"],
                            capture_output=True, text=True).stdout
    trouve = next((l.split()[2] for l in sortie.splitlines() if l.startswith("résultat :")), "aucun")
    ok = trouve == attendu
    echecs += not ok
    print(f"{'ok    ' if ok else 'ÉCHEC '} {nom} : {trouve} ha, attendu {attendu} ha")
sys.exit(echecs)
