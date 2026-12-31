"""Script de traitement QGIS : comparer deux versions d'un PLU au format CNIG.

Entrées : deux couches ZONE_URBA (avant, après). Sorties : les morceaux de zone dont le libellé change,
et un CSV qui les résume par couple de libellés.
Même méthode que la mémoire du PLUi d'UrbaScope (sql/63_memoire.sql) :
1. une zone de même libellé et de même géométrie dans les deux versions est écartée ;
2. les zones restantes sont croisées, seuls les morceaux de libellé différent sont gardés ;
3. un morceau de 50 m² ou moins, ou plus étroit que 2 m, est écarté : il vient du retracé des limites.

Dans QGIS : Boîte à outils de traitements, Scripts, « Ajouter un script à la boîte à outils ».
"""
from __future__ import annotations

import csv
from collections import defaultdict

from qgis.core import (
    QgsCoordinateTransform, QgsFeature, QgsFeatureRequest, QgsFeatureSink, QgsField, QgsFields, QgsGeometry, QgsProcessing,
    QgsProcessingAlgorithm, QgsProcessingException, QgsProcessingParameterFeatureSink,
    QgsProcessingParameterFeatureSource, QgsProcessingParameterField, QgsProcessingParameterFileDestination,
    QgsProcessingParameterNumber, QgsProject, QgsSpatialIndex, QgsWkbTypes,
)
from qgis.PyQt.QtCore import QMetaType


def _polygones(g: QgsGeometry) -> list[QgsGeometry]:
    """Parties polygonales d'une géométrie, rendue valide : une intersection peut aussi rendre des lignes."""
    if g.isEmpty():
        return []
    g = g.makeValid()
    return [QgsGeometry(p.clone()) for p in g.constParts()
            if QgsWkbTypes.geometryType(p.wkbType()) == QgsWkbTypes.PolygonGeometry]


class ComparerVersionsPlu(QgsProcessingAlgorithm):
    AVANT, APRES = "AVANT", "APRES"
    CHAMP_AVANT, CHAMP_APRES = "CHAMP_AVANT", "CHAMP_APRES"
    SURFACE_MIN, LARGEUR_MIN = "SURFACE_MIN", "LARGEUR_MIN"
    SORTIE, CSV = "SORTIE", "CSV"

    def name(self) -> str:
        return "comparer_versions_plu"

    def displayName(self) -> str:
        return "Comparer deux versions d'un PLU au format CNIG"

    def group(self) -> str:
        return "UrbaScope"

    def groupId(self) -> str:
        return "urbascope"

    def shortHelpString(self) -> str:
        return ("Garde les morceaux de zone dont le libellé change entre deux versions de ZONE_URBA. "
                "Les zones identiques sont écartées, puis les morceaux trop petits ou trop étroits. "
                "Les couches doivent être dans un système projeté en mètres, Lambert 93 en métropole. "
                "Document d'information sans valeur juridique.")

    def createInstance(self):
        return ComparerVersionsPlu()

    def initAlgorithm(self, config=None):
        poly = [QgsProcessing.TypeVectorPolygon]
        self.addParameter(QgsProcessingParameterFeatureSource(self.AVANT, "ZONE_URBA, version d'avant", poly))
        self.addParameter(QgsProcessingParameterField(self.CHAMP_AVANT, "Libellé de zone (avant)", "LIBELLE", self.AVANT))
        self.addParameter(QgsProcessingParameterFeatureSource(self.APRES, "ZONE_URBA, version d'après", poly))
        self.addParameter(QgsProcessingParameterField(self.CHAMP_APRES, "Libellé de zone (après)", "LIBELLE", self.APRES))
        self.addParameter(QgsProcessingParameterNumber(self.SURFACE_MIN, "Surface minimale d'un morceau (m²)",
                                                       QgsProcessingParameterNumber.Double, 50, minValue=0))
        self.addParameter(QgsProcessingParameterNumber(self.LARGEUR_MIN, "Largeur minimale d'un morceau (m)",
                                                       QgsProcessingParameterNumber.Double, 2, minValue=0))
        self.addParameter(QgsProcessingParameterFeatureSink(self.SORTIE, "Zones changées", QgsProcessing.TypeVectorPolygon))
        self.addParameter(QgsProcessingParameterFileDestination(self.CSV, "Résumé par couple de libellés", "CSV (*.csv)"))

    def processAlgorithm(self, parameters, context, feedback):
        # Une géométrie invalide est réparée plus bas (makeValid), comme ST_MakeValid côté PostGIS : on ne la rejette pas.
        context.setInvalidGeometryCheck(QgsFeatureRequest.GeometryNoCheck)
        avant = self.parameterAsSource(parameters, self.AVANT, context)
        apres = self.parameterAsSource(parameters, self.APRES, context)
        champ_a = self.parameterAsString(parameters, self.CHAMP_AVANT, context)
        champ_b = self.parameterAsString(parameters, self.CHAMP_APRES, context)
        surface_min = self.parameterAsDouble(parameters, self.SURFACE_MIN, context)
        demi_largeur = self.parameterAsDouble(parameters, self.LARGEUR_MIN, context) / 2
        crs = avant.sourceCrs()
        if crs.isGeographic():
            raise QgsProcessingException("Système en degrés : reprojeter les couches en mètres (Lambert 93 en métropole).")
        vers_avant = QgsCoordinateTransform(apres.sourceCrs(), crs, QgsProject.instance())

        # TYPEZONE est recopié s'il existe : il dit si la zone passe en A ou N, ou s'ouvre à l'urbanisation.
        type_a = "TYPEZONE" if avant.fields().lookupField("TYPEZONE") >= 0 else None
        type_b = "TYPEZONE" if apres.fields().lookupField("TYPEZONE") >= 0 else None

        def lire(source, champ, typ, transformer=None):
            zones = []
            for f in source.getFeatures():
                g = QgsGeometry(f.geometry())
                if transformer is not None and not transformer.isShortCircuited():
                    g.transform(transformer)
                lib = str(f[champ] or "")
                zones.append((lib, str(f[typ] or "") if typ else "", g, bytes(g.asWkb()) + lib.encode()))
            return zones

        za, zb = lire(avant, champ_a, type_a), lire(apres, champ_b, type_b, vers_avant)
        # Étape 1 : même libellé, même géométrie, octet pour octet.
        communes = {z[3] for z in za} & {z[3] for z in zb}
        za = [z for z in za if z[3] not in communes]
        zb = [z for z in zb if z[3] not in communes]
        feedback.pushInfo(f"{len(communes)} zones identiques écartées ; {len(za)} et {len(zb)} zones restent.")

        champs = QgsFields()
        for nom, typ in (("lib_avant", QMetaType.QString), ("lib_apres", QMetaType.QString),
                         ("type_avant", QMetaType.QString), ("type_apres", QMetaType.QString),
                         ("surface_m2", QMetaType.Double)):
            champs.append(QgsField(nom, typ))
        sink, dest = self.parameterAsSink(parameters, self.SORTIE, context, champs, QgsWkbTypes.MultiPolygon, crs)
        if sink is None:
            raise QgsProcessingException("Sortie impossible à créer.")

        index = QgsSpatialIndex()
        for i, z in enumerate(zb):
            f = QgsFeature(i)
            f.setGeometry(z[2])
            index.addFeature(f)

        resume = defaultdict(lambda: [0, 0.0])
        for n, (lib_a, typ_a, ga, _) in enumerate(za):
            if feedback.isCanceled():
                break
            feedback.setProgress(100 * n / max(1, len(za)))
            ga = ga.makeValid()
            for i in index.intersects(ga.boundingBox()):
                lib_b, typ_b, gb, _ = zb[i]
                if lib_b == lib_a:
                    continue
                for morceau in _polygones(ga.intersection(gb.makeValid())):
                    surface = morceau.area()
                    # Étape 3 : petit ou étroit, le morceau vient du retracé des limites.
                    if surface <= surface_min or morceau.buffer(-demi_largeur, 4).isEmpty():
                        continue
                    f = QgsFeature(champs)
                    f.setGeometry(QgsGeometry.collectGeometry([morceau]))
                    f.setAttributes([lib_a, lib_b, typ_a, typ_b, round(surface, 1)])
                    sink.addFeature(f, QgsFeatureSink.FastInsert)
                    resume[(lib_a, lib_b)][0] += 1
                    resume[(lib_a, lib_b)][1] += surface

        chemin = self.parameterAsFileOutput(parameters, self.CSV, context)
        with open(chemin, "w", newline="", encoding="utf-8") as fichier:
            w = csv.writer(fichier, delimiter=";")
            w.writerow(["lib_avant", "lib_apres", "morceaux", "surface_m2"])
            for (a, b), (nb, s) in sorted(resume.items(), key=lambda x: -x[1][1]):
                w.writerow([a, b, nb, round(s, 1)])
        total = sum(s for _, s in resume.values())
        feedback.pushInfo(f"{sum(nb for nb, _ in resume.values())} morceaux, {total / 1e4:.1f} ha de zonage changé.")
        return {self.SORTIE: dest, self.CSV: chemin, "SURFACE_HA": round(total / 1e4, 1)}
