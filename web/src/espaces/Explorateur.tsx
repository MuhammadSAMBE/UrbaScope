import type { Map as CarteML, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { MajEtat } from "../App";
import { urlSource, useCarte } from "../carte/Carte";
import { COULEUR_PSC_AUTRE, FAMILLES_PSC, LIBELLES_TYPEZONE, ZONES_CNIG, ZONES_DALTONIEN, expressionCouleurPsc, expressionCouleurZone } from "../carte/couleurs";
import { FicheParcelle } from "../composants/FicheParcelle";
import { PiedCarte } from "../composants/PiedCarte";
import { Recherche } from "../composants/Recherche";
import { MODE } from "../config";
import { communes, parcelleAuPoint, type Commune } from "../donnees/acces";
import type { EtatVue } from "../etat/url";
import { Question } from "../composants/Explication";

const ZOOM_PARCELLES = 15;

// Couches MapLibre de l'explorateur, regroupées par case à cocher.
const GROUPES: Record<string, string[]> = {
  zonage: ["zonage-fond", "zonage-contour", "zonage-libelle"],
  psc: ["psc-surf", "psc-surf-contour", "psc-lin", "psc-pct"],
  sup: ["sup-fond", "sup-contour"],
  parcelles: ["parcelle-contour"],
};

function ajouterCouches(carte: CarteML, etat: EtatVue) {
  if (carte.getLayer("zonage-fond")) return;
  const src = (n: string) => ({ source: urlSource(n), "source-layer": n });
  carte.addLayer({ id: "zonage-fond", type: "fill", ...src("zone_urba"), paint: { "fill-color": expressionCouleurZone(etat.palette) as never, "fill-opacity": etat.opacite / 100 } });
  carte.addLayer({ id: "zonage-contour", type: "line", ...src("zone_urba"), paint: { "line-color": "rgb(99,99,99)", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.3, 16, 1.5] } });
  carte.addLayer({ id: "sup-fond", type: "fill", ...src("servitude"), paint: { "fill-color": "#4477AA", "fill-opacity": 0.12 } });
  carte.addLayer({ id: "sup-contour", type: "line", ...src("servitude"), paint: { "line-color": "#4477AA", "line-width": 1.2, "line-dasharray": [3, 2] } });
  carte.addLayer({ id: "psc-surf", type: "fill", ...src("prescription_surf"), paint: { "fill-color": expressionCouleurPsc() as never, "fill-opacity": 0.18 } });
  carte.addLayer({ id: "psc-surf-contour", type: "line", ...src("prescription_surf"), paint: { "line-color": expressionCouleurPsc() as never, "line-width": 1.2 } });
  carte.addLayer({ id: "psc-lin", type: "line", ...src("prescription_lin"), paint: { "line-color": expressionCouleurPsc() as never, "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.8, 18, 2.5] } });
  carte.addLayer({ id: "psc-pct", type: "circle", ...src("prescription_pct"), paint: { "circle-color": expressionCouleurPsc() as never, "circle-radius": 4, "circle-stroke-color": "#fff", "circle-stroke-width": 1 } });
  carte.addLayer({ id: "parcelle-contour", type: "line", ...src("parcelle"), minzoom: ZOOM_PARCELLES, paint: { "line-color": "#333", "line-width": 0.5, "line-opacity": 0.7 } });
  carte.addLayer({ id: "parcelle-clic", type: "fill", ...src("parcelle"), minzoom: ZOOM_PARCELLES, paint: { "fill-color": "#000", "fill-opacity": 0 } });
  carte.addLayer({ id: "parcelle-selection", type: "line", ...src("parcelle"), filter: ["==", ["get", "idu"], ""], paint: { "line-color": "#FFD400", "line-width": 4 } });
  carte.addLayer({ id: "commune-contour", type: "line", ...src("commune"), paint: { "line-color": "#1d3557", "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.8, 14, 2.5] } });
  carte.addLayer({
    id: "zonage-libelle", type: "symbol", ...src("zone_urba"), minzoom: 14,
    layout: { "text-field": ["get", "libelle"], "text-font": ["Source Sans Pro Regular"], "text-size": 12 },
    paint: { "text-color": "#111", "text-halo-color": "#fff", "text-halo-width": 1.5 },
  });
}

interface Props { etat: EtatVue; maj: MajEtat }

export function Explorateur({ etat, maj }: Props) {
  const carte = useCarte()!;
  const [listeCommunes, setListeCommunes] = useState<Commune[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const cible = document.getElementById("panneau-contenu");

  useEffect(() => {
    communes().then(setListeCommunes).catch(() => setMessage("Liste des communes indisponible."));
  }, []);

  useEffect(() => {
    ajouterCouches(carte, etat);
    // Les couches restent sur la carte quand on change d'espace : on ne les retire pas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carte]);

  // Visibilité, filtres et opacité suivent l'état de l'URL.
  useEffect(() => {
    for (const [groupe, ids] of Object.entries(GROUPES)) {
      for (const id of ids) carte.setLayoutProperty(id, "visibility", etat.couches.includes(groupe) ? "visible" : "none");
    }
    const filtreZone: unknown[] = ["all", ["in", ["get", "typezone"], ["literal", etat.typezones]]];
    if (etat.commune) filtreZone.push(["==", ["get", "insee"], etat.commune]);
    for (const id of GROUPES.zonage) carte.setFilter(id, filtreZone as never);
    carte.setPaintProperty("zonage-fond", "fill-opacity", etat.opacite / 100);
    carte.setPaintProperty("zonage-fond", "fill-color", expressionCouleurZone(etat.palette) as never);
    carte.setFilter("parcelle-selection", ["==", ["get", "idu"], etat.idu ?? ""]);
  }, [carte, etat.couches, etat.typezones, etat.commune, etat.opacite, etat.palette, etat.idu]);

  // Clic : la parcelle sous le curseur. Sous le zoom 15, l'API cherche la parcelle au point.
  useEffect(() => {
    const surClic = async (e: MapLayerMouseEvent) => {
      const f = carte.queryRenderedFeatures(e.point, { layers: ["parcelle-clic"] })[0];
      if (f?.properties?.idu) {
        maj({ idu: String(f.properties.idu) });
        setMessage(null);
        return;
      }
      if (carte.getZoom() < ZOOM_PARCELLES) {
        const idu = MODE === "complet" ? await parcelleAuPoint(e.lngLat.lng, e.lngLat.lat) : null;
        if (idu) maj({ idu });
        else setMessage(`Zoom insuffisant : approchez-vous (niveau ${ZOOM_PARCELLES}) pour choisir une parcelle.`);
      }
    };
    carte.on("click", surClic);
    const curseur = () => (carte.getCanvas().style.cursor = "pointer");
    const normal = () => (carte.getCanvas().style.cursor = "");
    carte.on("mouseenter", "parcelle-clic", curseur);
    carte.on("mouseleave", "parcelle-clic", normal);
    return () => {
      carte.off("click", surClic);
      carte.off("mouseenter", "parcelle-clic", curseur);
      carte.off("mouseleave", "parcelle-clic", normal);
    };
  }, [carte, maj]);

  const basculer = (liste: string[], v: string) => (liste.includes(v) ? liste.filter((x) => x !== v) : [...liste, v]);
  const palette = etat.palette === "cnig" ? ZONES_CNIG : ZONES_DALTONIEN;

  const panneau = (
    <div className="explorateur">
      <h1>Explorateur du PLUi</h1>
      <Question question="Quelle règle s'applique ici ?" pour="instructeur, porteur de projet" />
      <Recherche
        onChoix={(r) => {
          carte.fitBounds(r.bbox, { padding: 40, maxZoom: r.type === "commune" ? 14 : 18, duration: 600 });
          if (r.type === "parcelle") maj({ idu: r.code });
          if (r.type === "commune") maj({ commune: r.code });
        }}
      />
      {message && <p className="avis" role="status">{message}</p>}

      <fieldset>
        <legend>Couches</legend>
        {[["zonage", "Zonage"], ["psc", "Prescriptions"], ["sup", "Servitudes d'utilité publique"], ["parcelles", "Parcelles (à partir du zoom 15)"]].map(([id, lib]) => (
          <label key={id} className="case">
            <input type="checkbox" checked={etat.couches.includes(id)} onChange={() => maj({ couches: basculer(etat.couches, id) })} />
            {lib}
          </label>
        ))}
        <label className="ligne">
          Fond
          <select onChange={(e) => {
            carte.setLayoutProperty("fond-plan", "visibility", e.target.value === "plan" ? "visible" : "none");
            carte.setLayoutProperty("fond-ortho", "visibility", e.target.value === "ortho" ? "visible" : "none");
          }}>
            <option value="plan">Plan IGN</option>
            <option value="ortho">Photographie aérienne</option>
          </select>
        </label>
        <label className="ligne">
          Opacité du zonage : {etat.opacite} %
          <input type="range" min={0} max={100} step={5} value={etat.opacite} onChange={(e) => maj({ opacite: Number(e.target.value) })} />
        </label>
      </fieldset>

      <fieldset>
        <legend>Filtres du zonage</legend>
        <label className="ligne">
          Commune
          <select value={etat.commune ?? ""} onChange={(e) => maj({ commune: e.target.value || null })}>
            <option value="">Les 49 communes</option>
            {listeCommunes.map((c) => (
              <option key={c.insee} value={c.insee}>{c.nom}{c.pilote ? " (pilote)" : ""}</option>
            ))}
          </select>
        </label>
        <div className="legende" role="group" aria-label="Types de zones">
          {Object.entries(LIBELLES_TYPEZONE).map(([code, lib]) => (
            <label key={code} className="case">
              <input type="checkbox" checked={etat.typezones.includes(code)} onChange={() => maj({ typezones: basculer(etat.typezones, code) })} />
              <span className="pastille" style={{ background: palette[code] }} aria-hidden="true" />
              {code} : {lib}
            </label>
          ))}
        </div>
        <label className="ligne">
          Couleurs
          <select value={etat.palette} onChange={(e) => maj({ palette: e.target.value as EtatVue["palette"] })}>
            <option value="cnig">Convention CNIG</option>
            <option value="daltonien">Adaptées aux daltoniens</option>
          </select>
        </label>
      </fieldset>

      {etat.couches.includes("psc") && (
        <details>
          <summary>Légende des prescriptions</summary>
          <ul className="legende">
            {FAMILLES_PSC.map((f) => (
              <li key={f.libelle}><span className="pastille" style={{ background: f.couleur }} aria-hidden="true" />{f.libelle}</li>
            ))}
            <li><span className="pastille" style={{ background: COULEUR_PSC_AUTRE }} aria-hidden="true" />Autres codes</li>
          </ul>
        </details>
      )}

      {etat.idu ? <FicheParcelle idu={etat.idu} onFermer={() => maj({ idu: null })} /> : <p className="aide">Cliquez sur une parcelle pour afficher sa fiche.</p>}
    </div>
  );

  return (
    <>
      {cible && createPortal(panneau, cible)}
      <PiedCarte ids={["gpu_plui", "gpu_sup", "etalab_cadastre"]} />
    </>
  );
}
