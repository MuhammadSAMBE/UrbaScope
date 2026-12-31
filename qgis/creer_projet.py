"""Fabrique le projet QGIS d'UrbaScope relié à PostGIS, puis exporte sa mise en page en image pour le README.

Usage (conteneur qgis) : python3 qgis/creer_projet.py
Le projet se connecte par le service PostgreSQL « urbascope » : aucun mot de passe n'est écrit dans le fichier.
Sur le poste, le service est décrit dans ~/.pg_service.conf (modèle : qgis/pg_service.conf.example).
"""
import os
from pathlib import Path

RACINE = Path(__file__).resolve().parents[1]
# Le service du conteneur pointe vers la base du réseau Docker ; celui du poste, vers le port publié.
SERVICE = Path("/tmp/pg_service.conf")
SERVICE.write_text(f"[urbascope]\nhost={os.environ['PGHOST']}\nport={os.environ['PGPORT']}\n"
                   f"dbname={os.environ['PGDATABASE']}\nuser={os.environ['PGUSER']}\npassword={os.environ['PGPASSWORD']}\n")
os.environ["PGSERVICEFILE"] = str(SERVICE)
for cle in ("PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD"):
    os.environ.pop(cle)

from qgis.core import (  # noqa: E402  (après la variable PGSERVICEFILE)
    QgsApplication, QgsCategorizedSymbolRenderer, QgsCoordinateReferenceSystem, QgsDataSourceUri, QgsFillSymbol,
    QgsLayoutExporter, QgsLayoutItemLabel, QgsLayoutItemLegend, QgsLayoutItemMap, QgsLayoutItemScaleBar,
    QgsLayoutPoint, QgsLayoutSize, QgsLegendStyle, QgsPalLayerSettings, QgsPrintLayout, QgsProject, QgsRasterLayer,
    QgsRectangle, QgsRendererCategory, QgsSingleSymbolRenderer, QgsTextBufferSettings, QgsTextFormat, QgsUnitTypes, QgsVectorLayer,
    QgsVectorLayerSimpleLabeling, QgsWkbTypes,
)
from qgis.PyQt.QtGui import QColor, QFont  # noqa: E402

app = QgsApplication([], False)
app.initQgis()

AVANT, APRES = "20200528", "20260915"
MENTION = "Document d'information sans valeur juridique. Seul le document approuvé par la collectivité fait foi."
# Mêmes classes et couleurs que l'interface (web/src/donnees/memoire.ts), palette « bright » de Paul Tol.
CLASSES = [
    ("vers_an", "Passage en zone agricole ou naturelle", "#228833"),
    ("ouverture", "Ouverture à l'urbanisation", "#AA3377"),
    ("hausse", "Constructibilité en hausse", "#EE6677"),
    ("baisse", "Constructibilité en baisse", "#4477AA"),
    ("nouveau_secteur", "Nouveau secteur", "#CCBB44"),
    ("nom", "Simple changement de nom", "#66CCEE"),
    ("non_classe", "Non classé", "#BBBBBB"),
]
# Couleurs du fichier ZONE_URBA.qml du CNIG, comme la carte web.
TYPES = [("U", "Urbaine", "176,0,6"), ("AUc", "À urbaniser", "212,0,6"), ("AUs", "À urbaniser bloquée", "232,135,102"),
         ("A", "Agricole", "255,240,0"), ("N", "Naturelle", "35,166,0")]


def police(taille: float, gras: bool = False) -> QgsTextFormat:
    f = QgsTextFormat()
    f.setFont(QFont("DejaVu Sans", 10, QFont.Bold if gras else QFont.Normal))
    f.setSize(taille)
    return f


def couche(table: str, nom: str, geom: str, srid: str, wkb, cle: str, filtre: str = "") -> QgsVectorLayer:
    uri = QgsDataSourceUri()
    uri.setConnection("urbascope", "", "", "")
    uri.setDataSource("diffusion", table, geom, filtre, cle)
    uri.setSrid(srid)
    uri.setWkbType(wkb)
    lyr = QgsVectorLayer(uri.uri(False), nom, "postgres")
    if not lyr.isValid():
        raise SystemExit(f"Couche PostGIS illisible : diffusion.{table}")
    return lyr


def categories(lyr: QgsVectorLayer, champ: str, valeurs, opacite: float, trait: str) -> None:
    cats = []
    for code, libelle, couleur in valeurs:
        sym = QgsFillSymbol.createSimple({"color": couleur, "outline_color": trait, "outline_width": "0.15"})
        cats.append(QgsRendererCategory(code, sym, libelle))
    lyr.setRenderer(QgsCategorizedSymbolRenderer(champ, cats))
    lyr.setOpacity(opacite)


def etiquettes(lyr: QgsVectorLayer, expression: str, taille: float, echelle_max: float) -> None:
    s = QgsPalLayerSettings()
    s.fieldName, s.isExpression = expression, True
    fmt = QgsTextFormat()
    fmt.setFont(QFont("DejaVu Sans"))
    fmt.setSize(taille)
    tampon = QgsTextBufferSettings()
    tampon.setEnabled(True)
    tampon.setSize(0.8)
    tampon.setColor(QColor("white"))
    fmt.setBuffer(tampon)
    s.setFormat(fmt)
    # Étiquettes à grande échelle seulement : à l'échelle de la Métropole, elles se recouvrent.
    s.scaleVisibility, s.minimumScale, s.maximumScale = True, echelle_max, 1
    lyr.setLabeling(QgsVectorLayerSimpleLabeling(s))
    lyr.setLabelsEnabled(True)


projet = QgsProject.instance()
projet.setTitle("UrbaScope, mémoire du PLUi de Grenoble-Alpes Métropole")
projet.setCrs(QgsCoordinateReferenceSystem("EPSG:2154"))

plan = QgsRasterLayer(
    "type=xyz&url=https://data.geopf.fr/wmts?SERVICE%3DWMTS%26REQUEST%3DGetTile%26VERSION%3D1.0.0"
    "%26LAYER%3DGEOGRAPHICALGRIDSYSTEMS.PLANIGNV2%26STYLE%3Dnormal%26TILEMATRIXSET%3DPM%26FORMAT%3Dimage/png"
    "%26TILEMATRIX%3D%7Bz%7D%26TILEROW%3D%7By%7D%26TILECOL%3D%7Bx%7D&zmax=19&zmin=0",
    "Plan IGN (IGN, Licence Ouverte 2.0)", "wms")
zonage = couche("zone_urba", "Zonage du PLUi en vigueur", "geom", "3857", QgsWkbTypes.MultiPolygon, "gid")
categories(zonage, "typezone", [(c, lib, f"{rgb},255") for c, lib, rgb in TYPES], 0.35, "#555555")
communes = couche("commune", "Communes", "geom", "3857", QgsWkbTypes.MultiPolygon, "insee")
sym = QgsFillSymbol.createSimple({"color": "0,0,0,0", "outline_color": "#1d3557", "outline_width": "0.4"})
communes.setRenderer(QgsSingleSymbolRenderer(sym))
changes = couche("memoire_changement_l93", f"Zones changées du {AVANT[6:]}/{AVANT[4:6]}/{AVANT[:4]} au {APRES[6:]}/{APRES[4:6]}/{APRES[:4]}",
                 "geom", "2154", QgsWkbTypes.Polygon, "id", f"avant = '{AVANT}' AND apres = '{APRES}'")
categories(changes, "classe", CLASSES, 0.85, "#222222")
etiquettes(changes, "lib_avant || ' devient ' || lib_apres", 7, 15000)

racine = projet.layerTreeRoot()
# Ordre de l'arbre, du haut vers le bas : communes, changements, zonage, fond de plan.
for lyr in (communes, changes, zonage, plan):
    projet.addMapLayer(lyr, False)
    racine.addLayer(lyr)
racine.findLayer(zonage.id()).setItemVisibilityChecked(False)

# Mise en page A4 paysage : carte, titre, légende des classes, échelle, sources et mention.
mise = QgsPrintLayout(projet)
mise.initializeDefaults()
mise.setName("Mémoire du PLUi")
page = mise.pageCollection().page(0)
page.setPageSize("A4", page.Landscape)
carte = QgsLayoutItemMap(mise)
mise.addLayoutItem(carte)
carte.attemptMove(QgsLayoutPoint(8, 22, QgsUnitTypes.LayoutMillimeters))
carte.attemptResize(QgsLayoutSize(200, 178, QgsUnitTypes.LayoutMillimeters))
# Cœur de l'agglomération, de Fontaine à Domène : 84 % de la surface changée y est. Le reste se voit en déplaçant la carte.
etendue = QgsRectangle(908500, 6450000, 925500, 6465100)
carte.zoomToExtent(etendue)
carte.setLayers([communes, changes, plan])
carte.setFrameEnabled(True)

titre = QgsLayoutItemLabel(mise)
titre.setText("Mémoire du PLUi : zones changées du 28/05/2020 au 15/09/2026")
titre.setTextFormat(police(16, True))
titre.attemptMove(QgsLayoutPoint(8, 6, QgsUnitTypes.LayoutMillimeters))
titre.attemptResize(QgsLayoutSize(280, 12, QgsUnitTypes.LayoutMillimeters))
mise.addLayoutItem(titre)

legende = QgsLayoutItemLegend(mise)
legende.setTitle("Nature du changement")
legende.setLinkedMap(carte)
legende.setAutoUpdateModel(False)
modele = legende.model().rootGroup()
modele.removeAllChildren()
modele.addLayer(changes).setName("Zones changées")
modele.addLayer(communes).setName("Limite communale")

legende.rstyle(QgsLegendStyle.Title).setTextFormat(police(11, True))
legende.rstyle(QgsLegendStyle.Subgroup).setTextFormat(police(9, True))
legende.rstyle(QgsLegendStyle.SymbolLabel).setTextFormat(police(8.5))
legende.attemptMove(QgsLayoutPoint(214, 22, QgsUnitTypes.LayoutMillimeters))
mise.addLayoutItem(legende)

echelle = QgsLayoutItemScaleBar(mise)
echelle.setStyle("Single Box")
echelle.setLinkedMap(carte)
echelle.applyDefaultSize()
echelle.setUnits(QgsUnitTypes.DistanceKilometers)
echelle.setNumberOfSegments(2)
echelle.setUnitsPerSegment(2)
echelle.setUnitLabel("km")
echelle.attemptMove(QgsLayoutPoint(214, 150, QgsUnitTypes.LayoutMillimeters))
mise.addLayoutItem(echelle)

sources = QgsLayoutItemLabel(mise)
sources.setText("Sources : archives CNIG du Géoportail de l'urbanisme (Licence Ouverte 2.0), règlement écrit par zone "
                "de Grenoble-Alpes Métropole, Plan IGN. Calcul UrbaScope : morceaux de plus de 50 m² et de plus de 2 m de large.\n\n"
                + MENTION)
sources.setTextFormat(police(8))
sources.attemptMove(QgsLayoutPoint(214, 165, QgsUnitTypes.LayoutMillimeters))
sources.attemptResize(QgsLayoutSize(76, 37, QgsUnitTypes.LayoutMillimeters))
mise.addLayoutItem(sources)
projet.layoutManager().addLayout(mise)

sortie = RACINE / "qgis" / "urbascope.qgz"
if not projet.write(str(sortie)):
    raise SystemExit("Projet non écrit")
reglages = QgsLayoutExporter.ImageExportSettings()
reglages.dpi = 110
capture = RACINE / "docs" / "captures" / "qgis_mise_en_page.png"
etat = QgsLayoutExporter(mise).exportToImage(str(capture), reglages)
print("projet :", sortie, "| mise en page :", capture, "| export :", etat == QgsLayoutExporter.Success)
print("objets :", changes.featureCount(), "morceaux,", zonage.featureCount(), "zones,", communes.featureCount(), "communes")
