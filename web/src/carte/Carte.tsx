import { Map as CarteML, NavigationControl, ScaleControl, addProtocol, setWorkerUrl, type ErrorEvent, type StyleSpecification } from "maplibre-gl";
import urlWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { Protocol } from "pmtiles";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DEMO, MODE, TUILES } from "../config";

// MapLibre 6 charge son worker à part : Vite doit l'empaqueter et nous donner son adresse.
setWorkerUrl(urlWorker);

const protocole = new Protocol();
addProtocol("pmtiles", protocole.tile);

const WMTS = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}";

// Couches vectorielles : Martin en mode complet, fichiers PMTiles en démo.
export const COUCHES_VECTEUR = ["commune", "zone_urba", "prescription_surf", "prescription_lin", "prescription_pct", "servitude", "parcelle", "anomalie", "anomalie_repere", "zone_controle", "parcelle_candidate"] as const;
const FICHIER_DEMO: Record<string, string> = { parcelle: "parcelles", anomalie: "controle", anomalie_repere: "controle", zone_controle: "controle", parcelle_candidate: "foncier" };
export function urlSource(nom: string): string {
  if (MODE === "demo") return `pmtiles://${location.origin}${DEMO}/${FICHIER_DEMO[nom] ?? "plui"}.pmtiles`;
  return `${TUILES}/${nom}`;
}

const style: StyleSpecification = {
  version: 8,
  glyphs: "https://data.geopf.fr/annexes/ressources/vectorTiles/fonts/{fontstack}/{range}.pbf",
  sources: {
    plan: { type: "raster", tiles: [`${WMTS}&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&FORMAT=image/png`], tileSize: 256, maxzoom: 19, attribution: "Plan IGN, IGN, Licence Ouverte 2.0" },
    ortho: { type: "raster", tiles: [`${WMTS}&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&FORMAT=image/jpeg`], tileSize: 256, maxzoom: 19, attribution: "Orthophotographie IGN, Licence Ouverte 2.0" },
  },
  layers: [
    { id: "fond-plan", type: "raster", source: "plan", paint: { "raster-saturation": -0.75, "raster-opacity": 0.9 } },
    { id: "fond-ortho", type: "raster", source: "ortho", layout: { visibility: "none" } },
  ],
};

const Contexte = createContext<CarteML | null>(null);
export const useCarte = () => useContext(Contexte);

interface Props {
  centre: [number, number]; zoom: number;
  // Vue imposée par un lien ou le bouton Retour, après la création de la carte.
  saut?: { centre: [number, number]; zoom: number } | null;
  onDeplacement: (lon: number, lat: number, zoom: number) => void; children?: ReactNode;
}

export function Carte({ centre, zoom, saut, onDeplacement, children }: Props) {
  const conteneur = useRef<HTMLDivElement>(null);
  const [carte, setCarte] = useState<CarteML | null>(null);
  const [chargee, setChargee] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (!conteneur.current) return;
    const m = new CarteML({
      container: conteneur.current,
      style,
      center: centre,
      zoom,
      maxBounds: [[4.9, 44.7], [6.6, 45.6]],
      attributionControl: { compact: true },
      // Nécessaire pour copier la carte dans la fiche PDF.
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    m.addControl(new NavigationControl({ visualizePitch: true }), "top-right");
    m.addControl(new ScaleControl({ unit: "metric", maxWidth: 120 }), "bottom-left");
    // style.load et non load : load attend toutes les tuiles du fond, une tuile IGN lente bloquerait l'interface.
    m.once("style.load", () => {
      // En démo, plusieurs couches partagent le même fichier PMTiles : une source par fichier.
      for (const nom of COUCHES_VECTEUR) {
        const url = urlSource(nom);
        if (!m.getSource(url)) m.addSource(url, { type: "vector", url });
      }
      setChargee(true);
    });
    m.on("error", (e: ErrorEvent) => {
      const msg = String(e.error?.message ?? "");
      if (/Failed to fetch|NetworkError|404|500/.test(msg)) setErreur("Une couche n'a pas pu être chargée. Vérifiez que l'API et le serveur de tuiles tournent.");
    });
    m.on("moveend", () => {
      const c = m.getCenter();
      onDeplacement(c.lng, c.lat, m.getZoom());
    });
    // Accès à la carte depuis les tests de bout en bout, en développement seulement.
    if (import.meta.env.DEV) (window as unknown as { __carte?: CarteML }).__carte = m;
    setCarte(m);
    return () => m.remove();
    // La carte est créée une seule fois ; le centre initial vient de l'URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (carte && saut) carte.jumpTo({ center: saut.centre, zoom: saut.zoom });
  }, [carte, saut]);

  return (
    <div className="carte">
      <div ref={conteneur} className="carte-fond" role="region" aria-label="Carte interactive" />
      {!chargee && <div className="carte-etat" role="status">Chargement de la carte…</div>}
      {erreur && <div className="carte-etat erreur" role="alert">{erreur}</div>}
      {carte && chargee && <Contexte.Provider value={carte}>{children}</Contexte.Provider>}
    </div>
  );
}
