"""Lance le script de comparaison hors de l'interface de QGIS, dans le conteneur qgis.

Usage : python3 qgis/lancer_comparaison.py <zone_urba avant> <zone_urba après> <dossier de sortie>
Les chemins acceptent /vsizip/ : une archive CNIG du Géoportail se lit sans la décompresser.
"""
import sys
from pathlib import Path

from qgis.core import QgsApplication, QgsProcessingFeedback, QgsVectorLayer

app = QgsApplication([], False)
app.initQgis()
from processing.core.Processing import Processing  # noqa: E402  (après initQgis)

Processing.initialize()
import processing  # noqa: E402

sys.path.insert(0, str(Path(__file__).parent))
from comparer_versions_plu import ComparerVersionsPlu  # noqa: E402

avant, apres, sortie = sys.argv[1:4]
Path(sortie).mkdir(parents=True, exist_ok=True)
for chemin in (avant, apres):
    if not QgsVectorLayer(chemin, "test", "ogr").isValid():
        raise SystemExit(f"Couche illisible : {chemin}")


class Journal(QgsProcessingFeedback):
    def pushInfo(self, info):
        print(info)


r = processing.run(ComparerVersionsPlu(), {
    "AVANT": avant, "CHAMP_AVANT": "LIBELLE", "APRES": apres, "CHAMP_APRES": "LIBELLE",
    "SURFACE_MIN": 50, "LARGEUR_MIN": 2,
    "SORTIE": f"{sortie}/zones_changees.gpkg", "CSV": f"{sortie}/resume.csv"}, feedback=Journal())
print("résultat :", r["SURFACE_HA"], "ha")
