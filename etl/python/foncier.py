"""Espace 3 : ventes DVF, bâtiments, emprises exclues et pente des parcelles."""
from __future__ import annotations

import csv
import gzip
import io
from pathlib import Path

from .commun import BRUT, DONNEES, connexion, dsn_ogr, enregistrer_source, journal, log, ogr_vers_pg, telecharger, wfs_geojson

ANNEES_DVF = range(2021, 2026)
COLONNES_DVF = ["id_mutation", "date_mutation", "numero_disposition", "nature_mutation", "valeur_fonciere",
                "code_commune", "id_parcelle", "nombre_lots", "lot1_numero", "code_type_local", "type_local",
                "surface_reelle_bati", "nombre_pieces_principales", "code_nature_culture", "surface_terrain",
                "longitude", "latitude"]


def dvf() -> None:
    """DVF géolocalisé d'Etalab, département 38, filtré sur les 49 communes."""
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="etalab_dvf", theme="Foncier", nom="Demandes de valeurs foncières géolocalisées",
                           producteur="DGFiP, géolocalisé par Etalab",
                           url="https://files.data.gouv.fr/geo-dvf/latest/csv/",
                           licence="Licence Ouverte 2.0, conditions d'usage DVF (pas de réidentification, pas d'indexation)",
                           format="CSV gz par département et par année",
                           remarque="Années 2021 à 2025. Les adresses ne sont pas chargées.")
        cnx.commit()
        with journal(cnx, "etalab_dvf") as etat:
            with cnx.cursor() as cur:
                cur.execute("SELECT insee FROM ref.commune")
                communes = {r[0] for r in cur.fetchall()}
                cur.execute("TRUNCATE foncier.dvf_ligne")
            total = 0
            for annee in ANNEES_DVF:
                f = telecharger(f"https://files.data.gouv.fr/geo-dvf/latest/csv/{annee}/departements/38.csv.gz",
                                BRUT / "dvf" / f"{annee}.csv.gz", max_age_jours=90)
                tampon = io.StringIO()
                w = csv.writer(tampon)
                with gzip.open(f, "rt", encoding="utf-8") as g:
                    for ligne in csv.DictReader(g):
                        if ligne["code_commune"] in communes:
                            w.writerow([ligne[c] or None for c in COLONNES_DVF])
                            total += 1
                tampon.seek(0)
                with cnx.cursor() as cur:
                    cur.execute("CREATE TEMP TABLE _dvf (" + ", ".join(f"{c} text" for c in COLONNES_DVF) + ") ON COMMIT DROP")
                    with cur.copy("COPY _dvf FROM STDIN WITH (FORMAT csv)") as cp:
                        cp.write(tampon.getvalue())
                    cur.execute("""
                        INSERT INTO foncier.dvf_ligne
                        SELECT id_mutation, date_mutation::date, numero_disposition, nature_mutation, valeur_fonciere::numeric,
                               code_commune, id_parcelle, nombre_lots::int, lot1_numero, code_type_local, type_local,
                               surface_reelle_bati::numeric, nombre_pieces_principales::int, code_nature_culture,
                               surface_terrain::numeric,
                               CASE WHEN longitude IS NOT NULL THEN
                                    ST_Transform(ST_SetSRID(ST_MakePoint(longitude::float, latitude::float), 4326), 2154) END
                        FROM _dvf""")
                cnx.commit()
                log.info("DVF %d chargé", annee)
            with cnx.cursor() as cur:
                cur.execute("SELECT min(date_mutation), max(date_mutation) FROM foncier.dvf_ligne")
                debut, fin = cur.fetchone()
                cur.execute("UPDATE ref.source SET nb_objets = %s, version = %s WHERE source_id = 'etalab_dvf'",
                            (total, f"mutations du {debut:%d/%m/%Y} au {fin:%d/%m/%Y}"))
            etat["lignes"] = total


ATTRIBUTS_BATIMENT = ["cleabs", "nature", "usage_1", "usage_2", "nombre_d_etages", "hauteur", "altitude_minimale_sol",
                      "altitude_maximale_toit", "date_d_apparition", "geometrie"]


def batiments() -> None:
    """Bâtiments BD TOPO, commune par commune. Le fichier brut est supprimé après chargement (place disque)."""
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="ign_bdtopo_batiment", theme="Foncier", nom="BD TOPO, bâtiments",
                           producteur="IGN", url="https://data.geopf.fr/wfs/ows (BDTOPO_V3:batiment)",
                           licence="Licence Ouverte 2.0", format="WFS, GeoJSON EPSG:2154")
        cnx.commit()
        with journal(cnx, "ign_bdtopo_batiment") as etat:
            with cnx.cursor() as cur:
                cur.execute("""SELECT insee, concat_ws(',', ST_XMin(b), ST_YMin(b), ST_XMax(b), ST_YMax(b))
                               FROM (SELECT insee, Box2D(geom) b FROM ref.commune) c ORDER BY insee""")
                communes = cur.fetchall()
                cur.execute("TRUNCATE foncier.batiment")
            cnx.commit()
            for insee, bbox in communes:
                f = wfs_geojson("BDTOPO_V3:batiment", BRUT / "bdtopo" / f"batiment_{insee}.geojson", bbox=f"{bbox},EPSG:2154",
                                tri="cleabs", proprietes=ATTRIBUTS_BATIMENT, max_age_jours=0)
                ogr_vers_pg(f, "foncier._stg_batiment", srs_source="EPSG:2154")
                with cnx.cursor() as cur:
                    # Seuls les bâtiments qui touchent une des 49 communes sont gardés.
                    cur.execute("""INSERT INTO foncier.batiment
                                   SELECT b.cleabs, b.nature, b.usage_1, b.usage_2, b.hauteur, b.nombre_d_etages,
                                          b.altitude_minimale_sol, b.altitude_maximale_toit, b.date_d_apparition::date,
                                          ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_Force2D(b.geom)), 3))
                                   FROM foncier._stg_batiment b
                                   WHERE EXISTS (SELECT 1 FROM ref.commune c WHERE ST_Intersects(c.geom, b.geom))
                                   ON CONFLICT (cleabs) DO NOTHING""")
                    cur.execute("DROP TABLE foncier._stg_batiment")
                cnx.commit()
                f.unlink()
            with cnx.cursor() as cur:
                cur.execute("SELECT count(*) FROM foncier.batiment")
                n = cur.fetchone()[0]
                cur.execute("UPDATE ref.source SET nb_objets = %s, version = 'BD TOPO, millésime servi par le WFS le jour du chargement' "
                            "WHERE source_id = 'ign_bdtopo_batiment'", (n,))
            etat["lignes"] = n


# Emprises BD TOPO où une parcelle libre n'est pas un potentiel à bâtir. Classement UrbaScope.
EMPRISES = {
    "BDTOPO_V3:zone_d_activite_ou_d_interet": """
        CASE WHEN categorie = 'Culture et loisirs' AND nature IN ('Espace public', 'Aire de détente', 'Parc de loisirs')
                  THEN 'parc ou espace public'
             WHEN categorie IN ('Science et enseignement', 'Santé', 'Sport', 'Administratif ou militaire', 'Religieux',
                                'Gestion des eaux', 'Culture et loisirs') THEN 'équipement'
             WHEN nature IN ('Déchèterie', 'Centrale électrique', 'Carrière', 'Mine') THEN 'équipement'
        END""",
    "BDTOPO_V3:equipement_de_transport": "CASE WHEN nature = 'Parking' THEN 'parking' END",
    "BDTOPO_V3:terrain_de_sport": "'équipement'",
    "BDTOPO_V3:cimetiere": "'cimetière'",
}


def emprises() -> None:
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="ign_bdtopo_emprises", theme="Foncier",
                           nom="BD TOPO, zones d'activité ou d'intérêt, équipements de transport, terrains de sport, cimetières",
                           producteur="IGN", url="https://data.geopf.fr/wfs/ows (BDTOPO_V3)",
                           licence="Licence Ouverte 2.0", format="WFS, GeoJSON EPSG:2154")
        cnx.commit()
        with journal(cnx, "ign_bdtopo_emprises") as etat:
            with cnx.cursor() as cur:
                cur.execute("SELECT concat_ws(',', ST_XMin(e), ST_YMin(e), ST_XMax(e), ST_YMax(e)) FROM (SELECT ST_Extent(geom) e FROM ref.commune) x")
                bbox = cur.fetchone()[0]
                cur.execute("DELETE FROM foncier.emprise_exclue WHERE source_id = 'ign_bdtopo_emprises'")
            cnx.commit()
            for couche, classement in EMPRISES.items():
                nom = couche.split(":")[1]
                f = wfs_geojson(couche, BRUT / "bdtopo" / f"{nom}.geojson", bbox=f"{bbox},EPSG:2154", tri="cleabs",
                                max_age_jours=30)
                ogr_vers_pg(f, "foncier._stg_emprise", srs_source="EPSG:2154")
                with cnx.cursor() as cur:
                    cur.execute("SELECT column_name FROM information_schema.columns WHERE table_schema = 'foncier' AND table_name = '_stg_emprise'")
                    colonnes = {r[0] for r in cur.fetchall()}
                    nature = "nature" if "nature" in colonnes else "NULL"
                    categorie = "categorie" if "categorie" in colonnes else "NULL::text"
                    cur.execute(f"""INSERT INTO foncier.emprise_exclue (categorie, nature, source_id, geom)
                                    SELECT c, n, 'ign_bdtopo_emprises', ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_Force2D(geom)), 3))
                                    FROM (SELECT ({classement.replace('categorie', categorie)}) AS c, {nature} AS n, geom
                                          FROM foncier._stg_emprise) s
                                    WHERE c IS NOT NULL AND ST_Dimension(geom) = 2""")
                    log.info("%s : %d emprises", nom, cur.rowcount)
                    cur.execute("DROP TABLE foncier._stg_emprise")
                # OGR ouvre sa propre connexion : la transaction doit être close avant la couche suivante.
                cnx.commit()
            with cnx.cursor() as cur:
                cur.execute("SELECT count(*) FROM foncier.emprise_exclue")
                etat["lignes"] = cur.fetchone()[0]


WMS_ALTI = "https://data.geopf.fr/wms-r/wms"
RESOLUTION_M = 5
TAILLE_MAX_PX = 5000


def mnt() -> Path:
    """MNT RGE ALTI à 5 m sur l'emprise des 49 communes, en tuiles de 5 000 pixels (limite du WMS)."""
    import numpy as np
    from osgeo import gdal
    gdal.UseExceptions()
    dossier = DONNEES / "alti"
    sortie = dossier / "mnt_5m.tif"
    if sortie.exists():
        return sortie
    dossier.mkdir(parents=True, exist_ok=True)
    with connexion() as cnx, cnx.cursor() as cur:
        cur.execute("SELECT ST_XMin(e), ST_YMin(e), ST_XMax(e), ST_YMax(e) FROM (SELECT ST_Extent(ST_Buffer(geom, 100)) e FROM ref.commune) x")
        xmin, ymin, xmax, ymax = (round(v / 100) * 100 for v in cur.fetchone())
    pas = RESOLUTION_M * TAILLE_MAX_PX
    tuiles = []
    for x0 in range(int(xmin), int(xmax), pas):
        for y0 in range(int(ymin), int(ymax), pas):
            x1, y1 = min(x0 + pas, int(xmax)), min(y0 + pas, int(ymax))
            l, h = (x1 - x0) // RESOLUTION_M, (y1 - y0) // RESOLUTION_M
            tif = dossier / f"mnt_{x0}_{y0}.tif"
            # Reprise : une tuile déjà convertie n'est pas téléchargée de nouveau.
            if tif.exists():
                tuiles.append(str(tif))
                continue
            brut = telecharger(WMS_ALTI, dossier / f"mnt_{x0}_{y0}.bil", max_age_jours=365, params={
                "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES",
                "STYLES": "", "CRS": "EPSG:2154", "BBOX": f"{x0},{y0},{x1},{y1}", "WIDTH": l, "HEIGHT": h,
                "FORMAT": "image/x-bil;bits=32"})
            tableau = np.fromfile(brut, dtype="<f4").reshape(h, l)
            ds = gdal.GetDriverByName("GTiff").Create(str(tif), l, h, 1, gdal.GDT_Float32, ["COMPRESS=DEFLATE", "PREDICTOR=3"])
            ds.SetGeoTransform((x0, RESOLUTION_M, 0, y1, 0, -RESOLUTION_M))
            ds.SetProjection("EPSG:2154")
            bande = ds.GetRasterBand(1)
            bande.SetNoDataValue(-99999)
            bande.WriteArray(np.where(tableau < -1000, -99999, tableau))
            ds = None
            brut.unlink()
            tuiles.append(str(tif))
    vrt = gdal.BuildVRT(str(dossier / "mnt.vrt"), tuiles)
    gdal.Translate(str(sortie), vrt, creationOptions=["COMPRESS=DEFLATE", "PREDICTOR=3", "TILED=YES"])
    vrt = None
    for t in tuiles:
        Path(t).unlink()
    log.info("MNT : %s (%.0f Mo)", sortie, sortie.stat().st_size / 1e6)
    return sortie


def pente() -> None:
    """Pente moyenne de chaque parcelle, en pourcentage, à partir du MNT à 5 m."""
    import numpy as np
    from osgeo import gdal, ogr
    gdal.UseExceptions()
    with connexion() as cnx:
        enregistrer_source(cnx, source_id="ign_rgealti", theme="Relief", nom="RGE ALTI, modèle numérique de terrain",
                           producteur="IGN", url=f"{WMS_ALTI} (ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES)",
                           licence="Licence Ouverte 2.0", format="WMS-R, BIL 32 bits, rééchantillonné à 5 m")
        cnx.commit()
        with journal(cnx, "ign_rgealti") as etat:
            source = mnt()
            pentes = DONNEES / "alti" / "pente_5m.tif"
            if not pentes.exists():
                gdal.DEMProcessing(str(pentes), str(source), "slope", slopeFormat="percent", computeEdges=True,
                                   creationOptions=["COMPRESS=DEFLATE", "TILED=YES"])
            ds = gdal.Open(str(pentes))
            valeurs = ds.GetRasterBand(1).ReadAsArray()
            # Chaque pixel reçoit le numéro de la parcelle qui le couvre, puis la moyenne se fait par numéro.
            cible = gdal.GetDriverByName("MEM").Create("", ds.RasterXSize, ds.RasterYSize, 1, gdal.GDT_Int32)
            cible.SetGeoTransform(ds.GetGeoTransform())
            cible.SetProjection(ds.GetProjection())
            pg = ogr.Open(dsn_ogr())
            couche = pg.ExecuteSQL("SELECT (row_number() OVER (ORDER BY idu))::int AS num, idu, geom FROM foncier.parcelle")
            gdal.RasterizeLayer(cible, [1], couche, options=["ATTRIBUTE=num"])
            numeros = cible.GetRasterBand(1).ReadAsArray()
            pg.ReleaseResultSet(couche)
            valide = (numeros > 0) & (valeurs > -9000)
            n = np.bincount(numeros[valide], minlength=numeros.max() + 1)
            somme = np.bincount(numeros[valide], weights=valeurs[valide], minlength=numeros.max() + 1)
            with cnx.cursor() as cur:
                cur.execute("SELECT idu FROM foncier.parcelle ORDER BY idu")
                idus = [r[0] for r in cur.fetchall()]
                cur.execute("TRUNCATE foncier.parcelle_pente")
                with cur.copy("COPY foncier.parcelle_pente (idu, pente_pct, nb_pixels) FROM STDIN") as cp:
                    for i, idu in enumerate(idus, 1):
                        if i < len(n) and n[i] > 0:
                            cp.write_row((idu, round(float(somme[i] / n[i]), 1), int(n[i])))
                        else:
                            cp.write_row((idu, None, 0))
                cur.execute("SELECT count(*) FILTER (WHERE nb_pixels > 0), count(*) FROM foncier.parcelle_pente")
                avec, total = cur.fetchone()
            log.info("pente : %d parcelles sur %d ont au moins un pixel", avec, total)
            etat["lignes"] = avec
