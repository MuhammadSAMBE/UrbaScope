import { Map as CarteML, type StyleSpecification } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { urlSource } from "../carte/Carte";
import { CLASSES_ANOMALIES, expressionCouleurNombre } from "../carte/couleurs";

const WMTS = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}";

function style(champ: string): StyleSpecification {
  const source = urlSource("zone_controle");
  return {
    version: 8,
    sources: {
      plan: { type: "raster", tiles: [`${WMTS}&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&FORMAT=image/png`], tileSize: 256, attribution: "Plan IGN" },
      zones: { type: "vector", url: source },
    },
    layers: [
      { id: "plan", type: "raster", source: "plan", paint: { "raster-saturation": -1, "raster-opacity": 0.6 } },
      { id: "fond", type: "fill", source: "zones", "source-layer": "zone_controle", paint: { "fill-color": expressionCouleurNombre(champ) as never, "fill-opacity": 0.75 } },
      { id: "contour", type: "line", source: "zones", "source-layer": "zone_controle", paint: { "line-color": "#555", "line-width": 0.4 } },
    ],
  };
}

interface Props { centre: [number, number]; zoom: number; onFermer: () => void }

// Deux cartes superposées et synchronisées. La carte « après » est découpée au niveau du curseur.
export function Comparateur({ centre, zoom, onFermer }: Props) {
  const gauche = useRef<HTMLDivElement>(null);
  const droite = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(50);

  useEffect(() => {
    if (!gauche.current || !droite.current) return;
    const options = { center: centre, zoom, maxBounds: [[4.9, 44.7], [6.6, 45.6]] as [[number, number], [number, number]], attributionControl: false as const };
    const avant = new CarteML({ container: gauche.current, style: style("nb_plui"), ...options });
    const apres = new CarteML({ container: droite.current, style: style("nb_migration"), ...options });
    let actif = false;
    const suivre = (de: CarteML, vers: CarteML) => () => {
      if (actif) return;
      actif = true;
      vers.jumpTo({ center: de.getCenter(), zoom: de.getZoom(), bearing: de.getBearing(), pitch: de.getPitch() });
      actif = false;
    };
    avant.on("move", suivre(avant, apres));
    apres.on("move", suivre(apres, avant));
    return () => {
      avant.remove();
      apres.remove();
    };
    // Les cartes sont créées à l'ouverture seulement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    addEventListener("keydown", touche);
    return () => removeEventListener("keydown", touche);
  }, [onFermer]);

  return (
    <div className="comparateur" role="dialog" aria-label="Comparaison avant et après migration">
      <div ref={gauche} className="comparateur-carte" />
      <div ref={droite} className="comparateur-carte" style={{ clipPath: `inset(0 0 0 ${position}%)` }} />
      <div className="comparateur-trait" style={{ left: `${position}%` }} aria-hidden="true" />
      <span className="comparateur-titre gauche">Avant : PLUi diffusé</span>
      <span className="comparateur-titre droite">Après : migration v2024</span>
      <div className="comparateur-commandes">
        <label>
          Position du curseur
          <input type="range" min={0} max={100} value={position} onChange={(e) => setPosition(Number(e.target.value))} />
        </label>
        <div className="legende-horizontale" aria-label="Anomalies par zone">
          <span>Anomalies par zone :</span>
          {CLASSES_ANOMALIES.map(([, couleur, lib]) => (
            <span key={lib}><span className="pastille" style={{ background: couleur }} aria-hidden="true" /> {lib}</span>
          ))}
        </div>
        <p className="aide">Compte les anomalies portées par chaque zone, toutes règles confondues. Les trous et écarts de limite ne portent sur aucune zone.</p>
        <button type="button" onClick={onFermer}>Fermer la comparaison</button>
      </div>
    </div>
  );
}
