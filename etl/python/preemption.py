"""Droit de préemption : calage de l'atlas 5_B du PLUi et numérisation du DPU renforcé.

L'atlas est un PDF d'images (150 dpi, sans géoréférencement). Chaque planche montre
le cadastre DGFiP 2024. On la cale par corrélation avec le cadastre Etalab, puis on
lit la trame hachurée du DPU renforcé et la trame orange des ZAD.
"""
from __future__ import annotations

import subprocess
from pathlib import Path

import numpy as np
from osgeo import gdal, ogr

from .commun import BRUT, PILOTE, connexion, dsn_ogr, enregistrer_source, journal, log, telecharger

gdal.UseExceptions()

RACINE = "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/5_Annexes/05_Preemption/"
NOTICE = RACINE + "5A_Notice_annexes_preemption.pdf"
ATLAS = RACINE + "5B_ATLAS_PREEMPTION.pdf"
DOSSIER = BRUT / "preemption"

# Ordre des planches, lu sur l'étiquette « Planche n° » de chaque page (pages 3 à 244).
PLANCHES = """
I3 B4 C4 G4 H4 I4 J4 B5 C5 E5 F5 G5 H5 I5 J5 K5 B6 C6 E6 F6 G6 H6 I6 J6 B7 C7 D7 E7 F7 G7 H7 I7 J7 B8 C8 D8 E8
F8 G8 H8 I8 B9 C9 D9 E9 F9 G9 H9 I9 J9 K9 C10 D10 E10 F10 G10 H10 I10 J10 K10 L10 M10 N10 D11 E11 F11 G11 H11
I11 J11 K11 L11 M11 N11 E12 F12 G12 H12 I12 J12 L12 M12 E13 F13 G13 H13 I13 J13 K13 L13 M13 E14 F14 G14 H14 I14
J14 K14 L14 M14 D15 E15 F15 G15 H15 I15 J15 K15 L15 E16 F16 G16 H16 I16 J16 K16 E17 F17 G17 H17 I17 J17 K17 L17
M17 E18 F18 G18 H18 I18 J18 K18 L18 M18 D19 E19 F19 G19 H19 I19 J19 K19 L19 M19 D20 E20 F20 G20 H20 I20 J20 K20
L20 M20 D21 E21 F21 G21 H21 I21 J21 K21 L21 M21 E22 F22 G22 H22 I22 J22 K22 C23 D23 E23 F23 G23 H23 I23 J23 K23
M23 N23 D24 E24 F24 G24 H24 I24 J24 K24 L24 M24 C25 D25 E25 F25 G25 H25 I25 J25 K25 L25 M25 C26 D26 E26 F26 G26
H26 J26 K26 L26 M26 D27 E27 F27 G27 H27 L27 M27 D28 E28 F28 G28 H28 C29 D29 E29 F29 G29 H29 C30 D30 G30 H30 B31
C31 D31 C32 D32 C33 D33
""".split()

# Zone de carte de la page (cadre extérieur), en pixels : hors légende et cartouche.
CARTE = (150, 109, 2300, 1645)


def pages() -> dict[str, Path]:
    """Extrait l'image de chaque page. Une page de l'atlas est une seule image JPEG."""
    pdf = telecharger(ATLAS, DOSSIER / "5B_ATLAS_PREEMPTION.pdf", max_age_jours=90)
    dossier = DOSSIER / "pages"
    if len(list(dossier.glob("p-*.jpg"))) != len(PLANCHES) + 2:
        dossier.mkdir(parents=True, exist_ok=True)
        subprocess.run(["pdfimages", "-j", str(pdf), str(dossier / "p")], check=True)
    fichiers = sorted(dossier.glob("p-*.jpg"))
    if len(fichiers) != len(PLANCHES) + 2:
        raise RuntimeError(f"{len(fichiers)} images au lieu de {len(PLANCHES) + 2}")
    return {nom: fichiers[i + 2] for i, nom in enumerate(PLANCHES)}


def lire(chemin: Path) -> np.ndarray:
    return gdal.Open(str(chemin)).ReadAsArray().astype(np.int16)


def _decaler(a: np.ndarray, dy: int, dx: int) -> np.ndarray:
    return np.roll(np.roll(a, dy, 0), dx, 1)


def dilater(a: np.ndarray, rayon: int) -> np.ndarray:
    """Dilatation carrée, en deux passes séparables."""
    out = a.copy()
    for d in range(1, rayon + 1):
        out |= _decaler(a, d, 0) | _decaler(a, -d, 0)
    res = out.copy()
    for d in range(1, rayon + 1):
        res |= _decaler(out, 0, d) | _decaler(out, 0, -d)
    return res


def masques(rgb: np.ndarray) -> dict[str, np.ndarray]:
    r, g, b = rgb
    lum = (r + g + b) / 3
    gris = (np.abs(r - b) < 18) & (np.abs(r - g) < 18)
    # Bleu violet, r et g proches. L'eau, bleu clair, a un vert bien plus fort que le rouge.
    bleu = (b - r > 14) & (b - g > 8) & (np.abs(r - g) < 25) & (lum < 215)
    # Limite de parcelle : trait gris fin, plus sombre que ses deux voisins dans une direction.
    crete = np.zeros_like(gris)
    for dy, dx in ((0, 2), (2, 0), (2, 2), (2, -2)):
        crete |= (lum < _decaler(lum, dy, dx) - 25) & (lum < _decaler(lum, -dy, -dx) - 25)
    # Les numéros et noms de rue sont noirs : on les écarte avec leur bord.
    texte = dilater(lum < 110, 2)
    return {
        "bati": gris & (r > 185) & (r < 222),
        "trait": crete & gris & (lum > 110) & (lum < 225) & ~texte & ~dilater(bleu, 2),
        "noir": (r < 60) & (g < 60) & (b < 60),
        # Bleu violet des trames DPU et DPUR et du contour des secteurs.
        "bleu": bleu,
        # Orange de la ZAD (légende de la page 2).
        "orange": (r - b > 90) & (r > 200) & (g > 80) & (g < 190),
    }


def cadre_interieur(noir: np.ndarray) -> tuple[int, int, int, int]:
    """Cadre fin de la maille : deuxième trait noir continu en partant de chaque bord."""
    h, w = noir.shape
    lig = np.where(noir.sum(1) > 0.6 * w)[0]
    col = np.where(noir.sum(0) > 0.6 * h)[0]

    def groupes(idx):
        g, debut = [], idx[0]
        for a, b in zip(idx, idx[1:]):
            if b != a + 1:
                g.append((debut, a)); debut = b
        g.append((debut, idx[-1]))
        return [(a + b) / 2 for a, b in g]

    gl, gc = groupes(lig), groupes(col)
    if len(gl) < 4 or len(gc) < 4:
        raise RuntimeError("cadre non trouvé")
    return int(round(gc[1])), int(round(gl[1])), int(round(gc[-2])), int(round(gl[-2]))


def raster_pg(sql: str, emprise: tuple[float, float, float, float], res: float) -> np.ndarray:
    """Rastérise une requête PostGIS sur une grille alignée sur l'emprise (xmin, ymin, xmax, ymax)."""
    src = gdal.OpenEx(dsn_ogr(), gdal.OF_VECTOR)
    xmin, ymin, xmax, ymax = emprise
    nx, ny = int(round((xmax - xmin) / res)), int(round((ymax - ymin) / res))
    dst = gdal.GetDriverByName("MEM").Create("", nx, ny, 1, gdal.GDT_Byte)
    dst.SetGeoTransform((xmin, res, 0, ymax, 0, -res))
    lyr = src.ExecuteSQL(sql)
    gdal.RasterizeLayer(dst, [1], lyr, burn_values=[1], options=["ALL_TOUCHED=TRUE"])
    src.ReleaseResultSet(lyr)
    return dst.GetRasterBand(1).ReadAsArray().astype(np.float32)


def distance_pg(sql: str, emprise, res: float, max_m: float) -> np.ndarray:
    """Distance en mètres au trait le plus proche, plafonnée à max_m."""
    a = raster_pg(sql, emprise, res).astype(np.uint8)
    src = gdal.GetDriverByName("MEM").Create("", a.shape[1], a.shape[0], 1, gdal.GDT_Byte)
    src.SetGeoTransform((emprise[0], res, 0, emprise[3], 0, -res))
    src.GetRasterBand(1).WriteArray(a)
    dst = gdal.GetDriverByName("MEM").Create("", a.shape[1], a.shape[0], 1, gdal.GDT_Float32)
    dst.SetGeoTransform(src.GetGeoTransform())
    gdal.ComputeProximity(src.GetRasterBand(1), dst.GetRasterBand(1),
                          ["VALUES=1", "DISTUNITS=GEO", f"MAXDIST={max_m}", f"NODATA={max_m}"])
    return dst.GetRasterBand(1).ReadAsArray()


def reduire(masque: np.ndarray, facteur: float) -> np.ndarray:
    """Moyenne par blocs, facteur = taille du pixel cible en pixels de l'image."""
    h, w = masque.shape
    ny, nx = int(h / facteur), int(w / facteur)
    ys = (np.arange(ny + 1) * facteur).astype(int)
    xs = (np.arange(nx + 1) * facteur).astype(int)
    c = np.pad(masque.astype(np.float32).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    s = c[ys[1:]][:, xs[1:]] - c[ys[:-1]][:, xs[1:]] - c[ys[1:]][:, xs[:-1]] + c[ys[:-1]][:, xs[:-1]]
    return s / np.outer(np.diff(ys), np.diff(xs))


def correler(grand: np.ndarray, petit: np.ndarray) -> tuple[int, int, float]:
    """Position (ligne, colonne) du petit raster dans le grand, par corrélation FFT."""
    H, W = grand.shape
    a = grand - grand.mean()
    b = np.zeros_like(a)
    p = petit - petit.mean()
    b[:p.shape[0], :p.shape[1]] = p
    c = np.fft.irfft2(np.fft.rfft2(a) * np.conj(np.fft.rfft2(b)), s=a.shape)
    c[H - p.shape[0] + 1:, :] = -np.inf
    c[:, W - p.shape[1] + 1:] = -np.inf
    i, j = np.unravel_index(np.argmax(c), c.shape)
    score = c[i, j] / (np.linalg.norm(p) * np.linalg.norm(a) + 1e-9)
    return int(i), int(j), float(score)


SQL_BATI = ("SELECT geom FROM foncier.batiment WHERE geom && ST_MakeEnvelope({},{},{},{},2154)")
SQL_PARC = ("SELECT ST_Boundary(geom) AS geom FROM foncier.parcelle "
            "WHERE geom && ST_MakeEnvelope({},{},{},{},2154)")


def caler(rgb: np.ndarray, approx: tuple[float, float], s0: float, marge: float = 400,
          echelles=None) -> dict:
    """Cale une planche. approx : coin haut gauche du cadre intérieur supposé (X, Y).

    Étape 1, bâti à 2 m par corrélation FFT. Étape 2, traits du parcellaire :
    recherche fine de la translation et de l'échelle qui minimisent la distance au cadastre.
    """
    m = masques(rgb)
    c0, r0, c1, r1 = cadre_interieur(m["noir"])
    x0, y0, x1, y1 = CARTE
    echelles = echelles if echelles is not None else [s0]
    meilleur = None
    res = 2.0
    for s in echelles:
        # Emprise de recherche : la page entière autour de la position supposée, plus une marge.
        X0 = approx[0] - (c0 - x0) * s - marge
        Y1 = approx[1] + (r0 - y0) * s + marge
        X1 = approx[0] + (x1 - c0) * s + marge
        Y0 = approx[1] - (y1 - r0) * s - marge
        emp = (X0, Y0, X1, Y1)
        grand = raster_pg(SQL_BATI.format(*emp), emp, res)
        petit = reduire(m["bati"][y0:y1, x0:x1], res / s)
        i, j, score = correler(grand, petit)
        if meilleur is None or score > meilleur["score"]:
            # Coin haut gauche de la zone de carte trouvé, puis coin du cadre intérieur.
            xc = X0 + j * res + (c0 - x0) * s
            yc = Y1 - i * res - (r0 - y0) * s
            meilleur = {"s": s, "x": xc, "y": yc, "score": score}
    # Étape 2 : traits du parcellaire, distance plafonnée à 6 m.
    s, xc, yc = meilleur["s"], meilleur["x"], meilleur["y"]
    rr, cc = np.nonzero(m["trait"][r0 + 5:r1 - 5, c0 + 5:c1 - 5])
    rr, cc = rr + r0 + 5, cc + c0 + 5
    rng = np.random.default_rng(0)
    k = rng.choice(len(rr), size=min(40000, len(rr)), replace=False)
    rr, cc = rr[k].astype(np.float64), cc[k].astype(np.float64)
    emp = (xc - 30, yc - (r1 - r0) * s * 1.02 - 30, xc + (c1 - c0) * s * 1.02 + 30, yc + 30)
    resf = 0.25
    dist = distance_pg(SQL_PARC.format(*emp), emp, resf, 6.0)

    def cout(s_, dx, dy):
        X = xc + dx + (cc - c0) * s_
        Y = yc + dy - (rr - r0) * s_
        jj = ((X - emp[0]) / resf).astype(int)
        ii = ((emp[3] - Y) / resf).astype(int)
        ok = (ii >= 0) & (jj >= 0) & (ii < dist.shape[0]) & (jj < dist.shape[1])
        return dist[ii[ok], jj[ok]]

    best = (np.inf, s, 0.0, 0.0)
    for pas, portee, ech in ((1.0, 6, [s * (1 + e) for e in np.linspace(-0.006, 0.006, 7)]),
                             (0.25, 1.5, None)):
        s_c, dx_c, dy_c = best[1], best[2], best[3]
        for s_ in (ech or [s_c * (1 + e) for e in np.linspace(-0.0015, 0.0015, 7)]):
            for dx in np.arange(dx_c - portee, dx_c + portee + 1e-9, pas):
                for dy in np.arange(dy_c - portee, dy_c + portee + 1e-9, pas):
                    v = cout(s_, dx, dy).mean()
                    if v < best[0]:
                        best = (v, s_, dx, dy)
    _, s, dx, dy = best
    # Erreur mesurée : décalage résiduel par carreau de 200 m. Dans chaque carreau, on cherche
    # la translation qui colle le mieux au cadastre ; sa longueur est l'erreur locale du calage.
    X = xc + dx + (cc - c0) * s
    Y = yc + dy - (rr - r0) * s
    carreau = 200.0
    kx = ((X - xc) // carreau).astype(int)
    ky = ((yc - Y) // carreau).astype(int)
    residus = []
    for cle in set(zip(kx.tolist(), ky.tolist())):
        sel = (kx == cle[0]) & (ky == cle[1])
        if sel.sum() < 500:
            continue  # carreau presque vide (forêt, champ) : pas assez de traits pour mesurer
        sous_r, sous_c = rr[sel], cc[sel]
        meilleur_local = (np.inf, 0.0, 0.0)
        for ex in np.arange(-3, 3.01, 0.25):
            for ey in np.arange(-3, 3.01, 0.25):
                Xl = xc + dx + ex + (sous_c - c0) * s
                Yl = yc + dy + ey - (sous_r - r0) * s
                jj = ((Xl - emp[0]) / resf).astype(int)
                ii = ((emp[3] - Yl) / resf).astype(int)
                ok = (ii >= 0) & (jj >= 0) & (ii < dist.shape[0]) & (jj < dist.shape[1])
                v = dist[ii[ok], jj[ok]].mean()
                if v < meilleur_local[0]:
                    meilleur_local = (v, ex, ey)
        residus.append(float(np.hypot(meilleur_local[1], meilleur_local[2])))
    residus = np.array(residus) if residus else np.array([np.nan])
    return {"s": float(s), "x": float(xc + dx), "y": float(yc + dy), "cadre_px": (c0, r0, c1, r1),
            "score_bati": round(float(meilleur["score"]), 3), "carreaux_mesures": int(np.isfinite(residus).sum()),
            "erreur_mediane_m": _mesure(np.nanmedian(residus)), "erreur_p90_m": _mesure(np.nanpercentile(residus, 90)),
            "erreur_max_m": _mesure(np.nanmax(residus))}


def _mesure(v) -> float | None:
    """Écart arrondi au centimètre ; aucun carreau mesuré donne une valeur vide, pas NaN (JSON invalide)."""
    return round(float(v), 2) if np.isfinite(v) else None


def position(nom: str) -> tuple[int, int]:
    """Colonne (A = 0) et ligne d'une planche, par exemple H13 donne (7, 13)."""
    return ord(nom[0]) - ord("A"), int(nom[1:])


def eroder(a: np.ndarray, rayon: int) -> np.ndarray:
    return ~dilater(~a, rayon)


def composantes(masque: np.ndarray) -> np.ndarray:
    """Étiquette les zones connexes (4 voisins) d'un masque, sans SciPy : GDAL vectorise puis rastérise."""
    h, w = masque.shape
    ds = gdal.GetDriverByName("MEM").Create("", w, h, 1, gdal.GDT_Byte)
    ds.GetRasterBand(1).WriteArray(masque.astype(np.uint8))
    vds = ogr.GetDriverByName("MEM").CreateDataSource("")
    lyr = vds.CreateLayer("c", geom_type=ogr.wkbPolygon)
    lyr.CreateField(ogr.FieldDefn("v", ogr.OFTInteger))
    gdal.Polygonize(ds.GetRasterBand(1), ds.GetRasterBand(1), lyr, 0, [], callback=None)
    lab = gdal.GetDriverByName("MEM").Create("", w, h, 1, gdal.GDT_Int32)
    for f in lyr:
        f.SetField("v", f.GetFID() + 1)
        lyr.SetFeature(f)
    gdal.RasterizeLayer(lab, [1], lyr, options=["ATTRIBUTE=v"])
    return lab.GetRasterBand(1).ReadAsArray()


def numeriser(rgb: np.ndarray, cal: dict) -> np.ndarray:
    """Classe chaque pixel du cadre intérieur : 0 rien, 1 DPU simple, 2 DPU renforcé, 3 ZAD.

    DPU renforcé : hachures bleues à 45 degrés, écartées de 18 pixels. Un filtre de ligne
    de 21 pixels garde les hachures et écarte les points du DPU simple (6 pixels).
    Une fermeture de 10 pixels comble l'espace entre deux hachures. Le bord obtenu suit
    la fin des hachures : on le reporte sur le trait du périmètre en reprenant chaque bande
    blanche entre deux hachures, close par ce trait.
    """
    m = masques(rgb)
    bleu = m["bleu"]
    acc = np.zeros(bleu.shape, np.int8)
    for k in range(-10, 11):
        acc += _decaler(bleu, -k, k)
    hachures = acc >= 15
    ferme = eroder(dilater(hachures, 10), 10)
    lab = composantes(~bleu)
    n = lab.max() + 1
    taille = np.bincount(lab.ravel(), minlength=n)
    dedans = np.bincount(lab.ravel(), weights=ferme.ravel(), minlength=n)
    # Une bande est retenue si elle est à 80 % dans la zone hachurée. Une bande qui fuit
    # par un trait interrompu rejoint le fond : elle est écartée, la zone fermée reste.
    garde = (dedans >= 0.8 * np.maximum(taille, 1)) & (taille < 0.05 * lab.size)
    garde[0] = False
    renforce = ferme | garde[lab]
    renforce = eroder(dilater(renforce, 2), 2)
    # Trous laissés par les noms de rue, qui coupent les hachures : on bouche ceux qui ne touchent pas
    # le bord de la page et font moins de 4 000 pixels (2 900 m²), soit moins qu'un îlot.
    trous = composantes(~renforce)
    nt = trous.max() + 1
    taille_t = np.bincount(trous.ravel(), minlength=nt)
    bord = np.unique(np.concatenate([trous[0], trous[-1], trous[:, 0], trous[:, -1]]))
    petit = taille_t < 4000
    petit[bord] = False
    petit[0] = False
    renforce |= petit[trous]
    points = bleu & ~dilater(hachures, 2)
    simple = eroder(dilater(points, 14), 14)
    zad = eroder(dilater(m["orange"], 6), 6)
    classe = np.zeros(bleu.shape, np.uint8)
    classe[simple] = 1
    classe[renforce] = 2
    classe[zad] = 3
    c0, r0, c1, r1 = cal["cadre_px"]
    return classe[r0:r1, c0:c1]


def vectoriser(classe: np.ndarray, cal: dict, planche: str) -> list[dict]:
    """Polygones par classe, en EPSG:2154, au format WKT."""
    s = cal["s"]
    h, w = classe.shape
    ds = gdal.GetDriverByName("MEM").Create("", w, h, 1, gdal.GDT_Byte)
    ds.SetGeoTransform((cal["x"], s, 0, cal["y"], 0, -s))
    ds.GetRasterBand(1).WriteArray(classe)
    vds = ogr.GetDriverByName("MEM").CreateDataSource("")
    lyr = vds.CreateLayer("c", geom_type=ogr.wkbPolygon)
    lyr.CreateField(ogr.FieldDefn("classe", ogr.OFTInteger))
    gdal.Polygonize(ds.GetRasterBand(1), ds.GetRasterBand(1), lyr, 0, [], callback=None)
    out = []
    for f in lyr:
        out.append({"planche": planche, "classe": f.GetField("classe"), "wkt": f.GetGeometryRef().ExportToWkt()})
    return out


NOTICE_CSV = Path(__file__).resolve().parents[2] / "ref" / "preemption" / "notice_5A_20260305.csv"
# Graine du calage : planche H13 (centre de Grenoble), position approchée par la place Victor-Hugo.
GRAINE = ("H13", (913217.0, 6458582.0))
ECHELLE = 0.0254 / 150 * 5000  # 1/5 000 imprimé à 150 dpi : 0,8467 m par pixel


def _maille(cales: dict[str, dict]) -> tuple[float, float, float, float]:
    """Ajuste X = a + W colonne et Y = b - H ligne sur les planches déjà calées."""
    noms = list(cales)
    col = np.array([position(n)[0] for n in noms], float)
    lig = np.array([position(n)[1] for n in noms], float)
    X = np.array([cales[n]["x"] for n in noms])
    Y = np.array([cales[n]["y"] for n in noms])
    if len(noms) < 3 or np.ptp(col) == 0 or np.ptp(lig) == 0:
        g = cales[GRAINE[0]]
        c0, r0, c1, r1 = g["cadre_px"]
        W, H = (c1 - c0) * g["s"], (r1 - r0) * g["s"]
        c, r = position(GRAINE[0])
        return g["x"] - W * c, W, g["y"] + H * r, H
    A = np.c_[np.ones_like(col), col]
    a, W = np.linalg.lstsq(A, X, rcond=None)[0]
    B = np.c_[np.ones_like(lig), -lig]
    b, H = np.linalg.lstsq(B, Y, rcond=None)[0]
    return a, W, b, H


def caler_atlas(noms: list[str] | None = None) -> dict[str, dict]:
    """Cale les planches de proche en proche depuis la graine. Une planche est retenue
    si au moins 5 carreaux de 200 m ont pu être mesurés et si 90 % d'entre eux sont à moins de 2 m."""
    fichiers = pages()
    noms = noms or PLANCHES
    g, approx = GRAINE
    cales = {g: caler(lire(fichiers[g]), approx, ECHELLE, marge=500,
                      echelles=[ECHELLE * (1 + e) for e in (-0.01, 0, 0.01)])}
    cales[g]["statut"] = "calée"
    c_g, r_g = position(g)
    restants = sorted((n for n in noms if n != g),
                      key=lambda n: abs(position(n)[0] - c_g) + abs(position(n)[1] - r_g))
    for n in restants:
        bons = {k: v for k, v in cales.items() if v["statut"] == "calée"}
        a, W, b, H = _maille(bons)
        c, r = position(n)
        prevu = (a + W * c, b - H * r)
        try:
            cal = caler(lire(fichiers[n]), prevu, bons[g]["s"], marge=150)
            ok = cal["carreaux_mesures"] >= 5 and cal["erreur_p90_m"] < 2.0
            cal["statut"] = "calée" if ok else "non calée"
            cal["motif"] = None if ok else f"{cal['carreaux_mesures']} carreaux mesurés, 90 % sous {cal['erreur_p90_m']} m"
        except Exception as e:  # planche sans cadre lisible
            cal = {"statut": "non calée", "motif": str(e)[:200]}
        cal["prevu"] = prevu
        cal["maille"] = (W, H)
        cales[n] = cal
        log.info("planche %s : %s (écart à la maille %s)", n, cal["statut"],
                 None if "x" not in cal else (round(cal["x"] - prevu[0], 1), round(cal["y"] - prevu[1], 1)))
    return cales


def planches_communes(insee: list[str], cales: dict | None = None) -> list[str]:
    """Planches dont la maille prévue touche les communes données."""
    with connexion() as cnx, cnx.cursor() as cur:
        cur.execute("SELECT ST_XMin(e), ST_YMin(e), ST_XMax(e), ST_YMax(e) FROM "
                    "(SELECT ST_Extent(geom)::geometry e FROM ref.commune WHERE insee = ANY(%s)) x", (insee,))
        emp = cur.fetchone()
        a, W, b, H = 913217.0 - 1723.0 * 7, 1723.0, 6458582.0 + 1204.0 * 13, 1204.0
        retenues = []
        for n in PLANCHES:
            c, r = position(n)
            x0, y1 = a + W * c, b - H * r
            if x0 > emp[2] + 50 or x0 + W < emp[0] - 50 or y1 < emp[1] - 50 or y1 - H > emp[3] + 50:
                continue
            cur.execute("SELECT EXISTS (SELECT 1 FROM ref.commune WHERE insee = ANY(%s) AND "
                        "ST_Intersects(geom, ST_MakeEnvelope(%s, %s, %s, %s, 2154)))",
                        (insee, x0 - 50, y1 - H - 50, x0 + W + 50, y1 + 50))
            if cur.fetchone()[0]:
                retenues.append(n)
    return retenues


def _deliberations(cnx) -> int:
    import csv
    with NOTICE_CSV.open(encoding="utf-8") as f, cnx.cursor() as cur:
        cur.execute("DELETE FROM foncier.preemption_deliberation")
        n = 0
        for ligne in csv.DictReader(f):
            cur.execute("""INSERT INTO foncier.preemption_deliberation (type, insee, secteur, dates, page, source_id)
                           VALUES (%s, NULLIF(%s, ''), %s, %s, %s, 'gam_notice_preemption')""",
                        (ligne["type"], ligne["insee"], ligne["secteur"], ligne["dates"], int(ligne["page"])))
            n += 1
    return n


def charger(insee: list[str] | None = None) -> None:
    """Calage et numérisation. Sans argument : les 49 communes."""
    telecharger(NOTICE, DOSSIER / "5A_Notice_annexes_preemption.pdf", max_age_jours=90)
    with connexion() as cnx:
        enregistrer_source(
            cnx, source_id="gam_notice_preemption", theme="Urbanisme",
            nom="PLUi, annexe 5A, notice des annexes relatives à la préemption",
            producteur="Grenoble-Alpes Métropole", url=NOTICE, licence="Document public, sans licence indiquée",
            version="Mise à jour n°8 du 5 mars 2026", format="PDF, 10 pages",
            remarque="Tableau recopié dans ref/preemption/notice_5A_20260305.csv, avec la page de chaque ligne")
        enregistrer_source(
            cnx, source_id="gam_atlas_preemption", theme="Urbanisme",
            nom="PLUi, annexe 5B, atlas de la préemption (numérisé par UrbaScope)",
            producteur="Grenoble-Alpes Métropole ; numérisation UrbaScope", url=ATLAS, licence="Document public, sans licence indiquée",
            version="Mise à jour n°8 du 5 mars 2026 (fichier du 04/05/2026)", format="PDF, 244 pages d'images à 150 dpi",
            remarque="Fond DGFiP 2024. Calage sur le cadastre Etalab, erreur mesurée par planche dans foncier.preemption_planche")
        cnx.commit()
        with journal(cnx, "gam_notice_preemption") as etat:
            etat["lignes"] = _deliberations(cnx)
        with journal(cnx, "gam_atlas_preemption") as etat:
            noms = planches_communes(insee) if insee else PLANCHES
            if GRAINE[0] not in noms:
                noms = [GRAINE[0]] + noms
            cales = caler_atlas(noms)
            fichiers = pages()
            n_trace = 0
            with cnx.cursor() as cur:
                cur.execute("DELETE FROM foncier.preemption_planche WHERE planche = ANY(%s)", (list(cales),))
                for nom, cal in cales.items():
                    page = PLANCHES.index(nom) + 3
                    if cal["statut"] == "calée":
                        c0, r0, c1, r1 = cal["cadre_px"]
                        x0, y1, s = cal["x"], cal["y"], cal["s"]
                        x1, y0 = x0 + (c1 - c0) * s, y1 - (r1 - r0) * s
                    else:
                        (x0, y1), (W, H) = cal["prevu"], cal["maille"]
                        x1, y0 = x0 + W, y1 - H
                    cur.execute("""INSERT INTO foncier.preemption_planche VALUES
                                   (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, ST_MakeEnvelope(%s, %s, %s, %s, 2154))""",
                                (nom, page, cal["statut"], cal.get("motif"), cal.get("s"), cal.get("carreaux_mesures"),
                                 cal.get("erreur_mediane_m"), cal.get("erreur_p90_m"), cal.get("erreur_max_m"),
                                 cal.get("score_bati"), x0, y0, x1, y1))
                    if cal["statut"] != "calée":
                        continue
                    classe = numeriser(lire(fichiers[nom]), cal)
                    for p in vectoriser(classe, cal, nom):
                        if p["classe"] == 0:
                            continue
                        cur.execute("""INSERT INTO foncier.preemption_trace (planche, type, geom)
                                       SELECT %s, %s, g FROM (SELECT (ST_Dump(ST_MakeValid(ST_GeomFromText(%s, 2154)))).geom g) x
                                       WHERE GeometryType(g) = 'POLYGON' AND ST_Area(g) >= 100""",
                                    (nom, ("dpu", "dpur", "zad")[p["classe"] - 1], p["wkt"]))
                        n_trace += cur.rowcount
            etat["lignes"] = n_trace
            log.info("%d planches calées sur %d", sum(c["statut"] == "calée" for c in cales.values()), len(cales))


if __name__ == "__main__":
    import sys
    charger(sys.argv[1:] or None)
