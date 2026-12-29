import type { Polygon } from "geojson";
import type { Map as CarteML, MapLayerMouseEvent } from "maplibre-gl";
import { Popup } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TerraDraw, TerraDrawPolygonMode, ValidateNotSelfIntersecting } from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import type { MajEtat } from "../App";
import { urlSource, useCarte } from "../carte/Carte";
import { LIBELLES_TYPEZONE } from "../carte/couleurs";
import { Courbe } from "../composants/Courbe";
import { PiedCarte } from "../composants/PiedCarte";
import { MENTION, MODE } from "../config";
import { communes, type Commune } from "../donnees/acces";
import {
  LIBELLE_TYPOLOGIE, PARAMETRES_DEFAUT, TYPOLOGIES, ZONES, bilanDvf, candidatsDemo, compter, decoderParametres, encoderParametres,
  expressionFiltre, hypotheses, potentiel, prix, secteurs, serie,
  type BilanDvf, type Critere, type GroupePrix, type Hypotheses, type Parametres, type Potentiel, type ResultatSecteur, type Typologie, type Zone,
} from "../donnees/foncier";
import type { EtatVue } from "../etat/url";
import { Pourquoi, Question } from "../composants/Explication";

const COUCHES_EXPLORATEUR = ["zonage-fond", "zonage-libelle", "psc-surf", "psc-surf-contour", "psc-lin", "psc-pct", "sup-fond", "sup-contour", "parcelle-contour"];
const COUCHES_PRIX = ["fon-prix", "fon-prix-secret", "fon-prix-contour", "fon-prix-survol"];
const COUCHES_POTENTIEL = ["fon-pot", "fon-pot-contour"];
const ZOOM_PARCELLES = 13;
const ANNEES = [2021, 2022, 2023, 2024, 2025];

// ColorBrewer PuBu à 5 classes : séquentielle, lisible par les daltoniens et en niveaux de gris.
const PALETTE_PRIX = ["#f1eef6", "#bdc9e1", "#74a9cf", "#2b8cbe", "#045a8d"];
const COULEUR_SECRET = "#d9d9d9";
// Paul Tol « bright » : vert et ocre restent distincts pour les daltoniens.
const COULEUR_SANS_VIGILANCE = "#228833";
const COULEUR_VIGILANCE = "#CCBB44";
const COULEURS_SECTEUR = { A: "#4477AA", B: "#AA3377" } as const;

const nombre = (n: number, d = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
const euros = (n: number) => `${nombre(n)} €/m²`;

// Quintiles des médianes communales, arrondis à 10 €/m² : chaque classe regroupe un cinquième des communes renseignées.
export function quintiles(valeurs: number[]): number[] {
  const v = [...valeurs].sort((a, b) => a - b);
  if (v.length < 5) return [];
  const seuils = [0.2, 0.4, 0.6, 0.8].map((q) => Math.round(v[Math.min(v.length - 1, Math.floor(q * v.length))] / 10) * 10);
  return [...new Set(seuils)];
}

function ajouterCouches(carte: CarteML) {
  if (carte.getLayer("fon-prix")) return;
  const src = (n: string) => ({ source: urlSource(n), "source-layer": n });
  // Hachures pour le secret : un aplat gris se confondrait avec la classe la plus claire.
  if (!carte.hasImage("hachure")) {
    const n = 8;
    const toile = document.createElement("canvas");
    toile.width = toile.height = n;
    const ctx = toile.getContext("2d")!;
    ctx.strokeStyle = "#7a7a7a";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, n);
    ctx.lineTo(n, 0);
    ctx.stroke();
    carte.addImage("hachure", ctx.getImageData(0, 0, n, n));
  }
  carte.addLayer({ id: "fon-prix", type: "fill", ...src("commune"), filter: ["in", ["get", "insee"], ["literal", []]], paint: { "fill-color": COULEUR_SECRET, "fill-opacity": 0.75 } });
  carte.addLayer({ id: "fon-prix-secret", type: "fill", ...src("commune"), paint: { "fill-pattern": "hachure" } });
  carte.addLayer({ id: "fon-prix-contour", type: "line", ...src("commune"), paint: { "line-color": "#ffffff", "line-width": 0.8 } });
  carte.addLayer({ id: "fon-prix-survol", type: "line", ...src("commune"), filter: ["==", ["get", "insee"], ""], paint: { "line-color": "#1d3557", "line-width": 3 } });
  carte.addLayer({
    id: "fon-pot", type: "fill", ...src("parcelle_candidate"), minzoom: ZOOM_PARCELLES, layout: { visibility: "none" },
    paint: {
      "fill-color": ["case", ["any", ["to-boolean", ["get", "oap"]], ["to-boolean", ["get", "paysage"]], ["to-boolean", ["get", "patrimoine"]], ["to-boolean", ["get", "emplacement_reserve"]], ["to-boolean", ["get", "pente_inconnue"]], ["to-boolean", ["get", "entoure"]]], COULEUR_VIGILANCE, COULEUR_SANS_VIGILANCE],
      "fill-opacity": 0.55,
    },
  });
  carte.addLayer({ id: "fon-pot-contour", type: "line", ...src("parcelle_candidate"), minzoom: ZOOM_PARCELLES, layout: { visibility: "none" }, paint: { "line-color": "#333333", "line-width": 0.6 } });
}

function visibilite(carte: CarteML, ids: string[], visible: boolean) {
  for (const id of ids) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
}

interface Props { etat: EtatVue; maj: MajEtat }

export function Foncier({ etat, maj }: Props) {
  const carte = useCarte()!;
  const cible = document.getElementById("panneau-contenu");
  const onglet = ["prix", "potentiel", "secteurs", "methode"].includes(etat.onglet) ? etat.onglet : "prix";
  const parametres = useMemo(() => decoderParametres(etat.potentiel), [etat.potentiel]);
  const majParametres = (p: Partial<Parametres>) => maj({ potentiel: encoderParametres({ ...parametres, ...p }) });

  useEffect(() => {
    ajouterCouches(carte);
    const masquees = COUCHES_EXPLORATEUR.filter((id) => carte.getLayer(id) && carte.getLayoutProperty(id, "visibility") !== "none");
    visibilite(carte, masquees, false);
    return () => {
      visibilite(carte, [...COUCHES_PRIX, ...COUCHES_POTENTIEL], false);
      visibilite(carte, masquees, true);
    };
  }, [carte]);

  // Filtre des parcelles au niveau de l'espace : les onglets Potentiel et Secteurs montrent la même sélection.
  useEffect(() => {
    for (const id of COUCHES_POTENTIEL) if (carte.getLayer(id)) carte.setFilter(id, expressionFiltre(parametres));
  }, [carte, parametres]);

  useEffect(() => {
    visibilite(carte, COUCHES_PRIX, onglet === "prix");
    visibilite(carte, COUCHES_POTENTIEL, onglet === "potentiel" || onglet === "secteurs");
  }, [carte, onglet]);

  const onglets = (
    <div className="onglets" role="tablist" aria-label="Vues du foncier">
      {[["prix", "Prix DVF"], ["potentiel", "Potentiel"], ["secteurs", "Secteurs"], ["methode", "Méthode"]].map(([id, lib]) => (
        <button key={id} type="button" role="tab" aria-selected={onglet === id} className={onglet === id ? "actif" : ""} onClick={() => maj({ onglet: id })}>{lib}</button>
      ))}
    </div>
  );

  return (
    <>
      {cible && createPortal(
        <div className="foncier">
          <h1>Foncier</h1>
          <Question question="Où étudier un potentiel foncier, et à quel prix ?" pour="aménageur, collectivité" />
          <p className="mention">{MENTION}</p>
          {onglets}
          {onglet === "prix" && <VuePrix etat={etat} maj={maj} />}
          {onglet === "potentiel" && <VuePotentiel parametres={parametres} majParametres={majParametres} />}
          {onglet === "secteurs" && <VueSecteurs parametres={parametres} />}
          {onglet === "methode" && <VueMethode />}
        </div>,
        cible,
      )}
      <PiedCarte ids={onglet === "prix" ? ["etalab_dvf", "ign_adminexpress"] : ["gpu_plui", "etalab_cadastre", "ign_bdtopo_batiment", "ign_bdtopo_emprises", "ign_rgealti", "gpu_sup"]} />
    </>
  );
}

function VuePrix({ etat, maj }: Props) {
  const carte = useCarte()!;
  const typologie = etat.typologie as Typologie;
  const [groupes, setGroupes] = useState<GroupePrix[] | null>(null);
  const [zones, setZones] = useState<GroupePrix[]>([]);
  const [metropole, setMetropole] = useState<GroupePrix[]>([]);
  const [serieCommune, setSerieCommune] = useState<GroupePrix[]>([]);
  const [listeCommunes, setListeCommunes] = useState<Commune[]>([]);
  const [survol, setSurvol] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [bilan, setBilan] = useState<BilanDvf | null>(null);
  const focus = survol ?? etat.commune;

  useEffect(() => {
    communes().then(setListeCommunes).catch(() => undefined);
    bilanDvf().then(setBilan).catch(() => undefined);
  }, []);
  useEffect(() => {
    setGroupes(null);
    // Ignore les réponses d'une typologie ou d'une période déjà quittée.
    let actif = true;
    prix("commune", typologie, etat.annee).then((g) => actif && setGroupes(g)).catch(() => actif && setErreur("Prix DVF indisponibles. Lancez make charger."));
    prix("typezone", typologie, etat.annee).then((z) => actif && setZones(z)).catch(() => actif && setZones([]));
    serie("metropole", "200040715", typologie).then((s) => actif && setMetropole(s)).catch(() => actif && setMetropole([]));
    return () => { actif = false; };
  }, [typologie, etat.annee]);
  useEffect(() => {
    if (!focus) return setSerieCommune([]);
    let actif = true;
    serie("commune", focus, typologie).then((s) => actif && setSerieCommune(s)).catch(() => actif && setSerieCommune([]));
    return () => { actif = false; };
  }, [focus, typologie]);

  const seuils = useMemo(() => quintiles((groupes ?? []).map((g) => g.prix_m2_median)), [groupes]);
  const classe = (v: number) => seuils.filter((s) => v >= s).length;

  // Couleur par commune : classe de la médiane, gris si moins de 5 ventes.
  useEffect(() => {
    if (!carte.getLayer("fon-prix")) return;
    const branches = (groupes ?? []).flatMap((g) => [g.code, PALETTE_PRIX[classe(g.prix_m2_median)]]);
    const codes = (groupes ?? []).map((g) => g.code);
    carte.setPaintProperty("fon-prix", "fill-color", (branches.length ? ["match", ["get", "insee"], ...branches, COULEUR_SECRET] : COULEUR_SECRET) as never);
    carte.setFilter("fon-prix", ["in", ["get", "insee"], ["literal", codes]]);
    carte.setFilter("fon-prix-secret", ["!", ["in", ["get", "insee"], ["literal", codes]]]);
  }, [carte, groupes, seuils]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (carte.getLayer("fon-prix-survol")) carte.setFilter("fon-prix-survol", ["==", ["get", "insee"], focus ?? ""]);
  }, [carte, focus]);

  // Survol et clic sur la carte : mêmes effets que dans le tableau.
  useEffect(() => {
    const bulle = new Popup({ closeButton: false, closeOnClick: false, maxWidth: "260px" });
    const bouger = (e: MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f) return;
      const insee = String(f.properties?.insee);
      setSurvol(insee);
      const g = groupes?.find((x) => x.code === insee);
      const texte = g ? `${euros(g.prix_m2_median)}<br>${nombre(g.nb)} ventes` : "Moins de 5 ventes : médiane non diffusée";
      bulle.setLngLat(e.lngLat).setHTML(`<strong>${f.properties?.nom ?? insee}</strong><br>${texte}`).addTo(carte);
    };
    const sortir = () => { setSurvol(null); bulle.remove(); };
    const cliquer = (e: MapLayerMouseEvent) => {
      const insee = e.features?.[0]?.properties?.insee;
      if (insee) maj({ commune: etat.commune === insee ? null : String(insee) });
    };
    for (const c of ["fon-prix", "fon-prix-secret"]) {
      carte.on("mousemove", c, bouger);
      carte.on("mouseleave", c, sortir);
      carte.on("click", c, cliquer);
    }
    return () => {
      for (const c of ["fon-prix", "fon-prix-secret"]) {
        carte.off("mousemove", c, bouger);
        carte.off("mouseleave", c, sortir);
        carte.off("click", c, cliquer);
      }
      bulle.remove();
    };
  }, [carte, groupes, etat.commune, maj]);

  const nomCommune = (insee: string | null) => listeCommunes.find((c) => c.insee === insee)?.nom ?? insee ?? "";
  const tries = [...(groupes ?? [])].sort((a, b) => b.prix_m2_median - a.prix_m2_median);
  const secret = listeCommunes.length && groupes ? listeCommunes.length - groupes.length : 0;
  const retenues = bilan?.motifs.filter((m) => m.typologie === typologie && m.motif === "retenue").reduce((s, m) => s + m.nb, 0);

  return (
    <>
      <fieldset>
        <legend>Marché observé</legend>
        <label className="ligne">
          Type de bien
          <select value={typologie} onChange={(e) => maj({ typologie: e.target.value })}>
            {TYPOLOGIES.map((t) => <option key={t} value={t}>{LIBELLE_TYPOLOGIE[t]}</option>)}
          </select>
        </label>
        <label className="ligne">
          Période
          <select value={etat.annee ?? ""} onChange={(e) => maj({ annee: e.target.value ? Number(e.target.value) : null })}>
            <option value="">2021 à 2025, cinq ans cumulés</option>
            {ANNEES.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
      </fieldset>
      {bilan && (
        <p className="aide">
          Mutations du {new Date(bilan.periode.debut).toLocaleDateString("fr-FR")} au {new Date(bilan.periode.fin).toLocaleDateString("fr-FR")}.
          {retenues !== undefined && ` ${nombre(retenues)} ventes retenues pour ce type, sur cinq ans.`}
        </p>
      )}
      <p className="avis">Aucune vente individuelle n'est affichée. Un groupe de moins de 5 ventes reste gris et sans valeur.</p>
      <Pourquoi source="conditions d'usage de DVF, article R112 A-3 du livre des procédures fiscales">
        Un groupe trop petit permettrait de retrouver une vente et son acheteur. Le seuil de 5 ventes est la règle du projet.
      </Pourquoi>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}

      <div className="legende-panneau" aria-label="Légende du prix médian">
        <strong>Prix médian par commune, en €/m²</strong>
        {seuils.length === 0 && groupes && <p className="aide">Trop peu de communes renseignées pour former des classes.</p>}
        <ul className="legende">
          {seuils.length > 0 && [0, ...seuils].map((s, i) => (
            <li key={s}>
              <span className="pastille" style={{ background: PALETTE_PRIX[i] }} aria-hidden="true" />
              {i === 0 ? `moins de ${nombre(seuils[0])}` : i === seuils.length ? `${nombre(s)} et plus` : `${nombre(s)} à ${nombre(seuils[i])}`}
            </li>
          ))}
          <li><span className="pastille hachure" aria-hidden="true" />moins de 5 ventes ({secret} communes)</li>
        </ul>
        <p className="aide">Classes : quintiles des médianes communales, arrondis à 10 €/m².</p>
      </div>

      <h3>Évolution annuelle</h3>
      <Courbe
        titre={`Prix médian, ${LIBELLE_TYPOLOGIE[typologie].toLowerCase()}`}
        unite="€/m²"
        series={[
          { nom: "Métropole", points: metropole.map((g) => [g.annee!, g.prix_m2_median, g.nb]) },
          ...(focus ? [{ nom: nomCommune(focus), points: serieCommune.map((g) => [g.annee!, g.prix_m2_median, g.nb] as [number, number, number]) }] : []),
        ]}
      />
      {etat.commune && etat.commune === focus && serieCommune.length < ANNEES.length && <p className="aide">{nomCommune(etat.commune)} : les années à moins de 5 ventes manquent.</p>}

      <h3>Par type de zone du PLUi</h3>
      <table className="tableau-regles">
        <thead><tr><th>Zone</th><th>Médiane</th><th>Ventes</th></tr></thead>
        <tbody>
          {zones.map((z) => (
            <tr key={z.code}><td>{LIBELLES_TYPEZONE[z.code] ? `${z.code}, ${LIBELLES_TYPEZONE[z.code].toLowerCase()}` : z.code}</td><td className="nombre">{euros(z.prix_m2_median)}</td><td className="nombre">{nombre(z.nb)}</td></tr>
          ))}
        </tbody>
      </table>
      {typologie === "terrain_a_batir" && <p className="aide">En zone A et N, la nature « terrain à bâtir » de DVF couvre surtout des terrains agricoles : la médiane y est très basse.</p>}

      <h3>Par commune</h3>
      {!groupes && !erreur && <p role="status">Chargement…</p>}
      {groupes && groupes.length === 0 && <p>Aucun groupe d'au moins 5 ventes pour ce choix.</p>}
      {tries.length > 0 && (
        <table className="tableau-regles">
          <thead><tr><th>Commune</th><th>Médiane</th><th>Ventes</th></tr></thead>
          <tbody>
            {tries.map((g) => (
              <tr key={g.code} className={focus === g.code ? "choisie" : ""} onMouseEnter={() => setSurvol(g.code)} onMouseLeave={() => setSurvol(null)}>
                <td>
                  <button type="button" className="lien" aria-pressed={etat.commune === g.code} onFocus={() => setSurvol(g.code)} onBlur={() => setSurvol(null)}
                    onClick={() => maj({ commune: etat.commune === g.code ? null : g.code })}>
                    <span className="pastille" style={{ background: PALETTE_PRIX[classe(g.prix_m2_median)] }} aria-hidden="true" /> {g.libelle}
                  </button>
                </td>
                <td className="nombre">{euros(g.prix_m2_median)}</td>
                <td className="nombre">{nombre(g.nb)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

const LIBELLE_ZONE: Record<Zone, string> = { U: "U, urbaine", AUc: "AUc, à urbaniser ouverte", AUs: "AUs, à urbaniser fermée" };
const VIGILANCE: { cle: keyof Potentiel["vigilance"]; libelle: string }[] = [
  { cle: "oap", libelle: "dans un périmètre d'OAP" },
  { cle: "paysage", libelle: "avec une protection paysagère ou écologique" },
  { cle: "risque", libelle: "dans une servitude de risque" },
  { cle: "patrimoine", libelle: "dans une servitude de patrimoine" },
  { cle: "emplacement_reserve", libelle: "avec un emplacement réservé" },
  { cle: "pente_inconnue", libelle: "sans pente calculée" },
  { cle: "entoure", libelle: "qui entourent d'autres parcelles" },
];

function useHypotheses() {
  const [h, setH] = useState<Hypotheses | null>(null);
  useEffect(() => { hypotheses().then(setH).catch(() => setH(null)); }, []);
  return h;
}

function Curseur({ id, libelle, valeur, min, max, pas, unite, onChange }: { id: string; libelle: string; valeur: number; min: number; max: number; pas: number; unite: string; onChange: (v: number) => void }) {
  // Valeur locale : la carte se met à jour au relâchement, pas à chaque pixel.
  const [v, setV] = useState(valeur);
  useEffect(() => setV(valeur), [valeur]);
  return (
    <label className="curseur" htmlFor={id}>
      <span>{libelle} : <strong>{nombre(v)} {unite}</strong></span>
      <input id={id} type="range" min={min} max={max} step={pas} value={v}
        onChange={(e) => setV(Number(e.target.value))}
        onPointerUp={() => onChange(v)} onKeyUp={() => onChange(v)} onBlur={() => v !== valeur && onChange(v)} />
    </label>
  );
}

function VuePotentiel({ parametres, majParametres }: { parametres: Parametres; majParametres: (p: Partial<Parametres>) => void }) {
  const carte = useCarte()!;
  const h = useHypotheses();
  const [resultat, setResultat] = useState<Potentiel | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [zoom, setZoom] = useState(carte.getZoom());

  useEffect(() => {
    const suivre = () => setZoom(carte.getZoom());
    carte.on("zoomend", suivre);
    return () => { carte.off("zoomend", suivre); };
  }, [carte]);

  useEffect(() => {
    let actif = true;
    setResultat(null);
    const calcul = MODE === "demo"
      ? Promise.all([candidatsDemo(), communes()]).then(([liste, coms]) => compter(liste, parametres, new Map(coms.map((c) => [c.insee, c.nom]))))
      : potentiel(parametres);
    calcul.then((r) => actif && setResultat(r)).catch(() => actif && setErreur("Potentiel indisponible. Lancez make charger."));
    return () => { actif = false; };
  }, [carte, parametres]);

  useClicParcelle(carte);

  const basculer = <T extends string>(liste: T[], v: T) => (liste.includes(v) ? liste.filter((x) => x !== v) : [...liste, v]);
  const criteres = h?.criteres ?? ({} as Record<Critere, string>);
  const exclusions: Critere[] = ["parc", "equipement", "parking", "cimetiere", "inconstructible", "emplacement_reserve", "oap", "paysage", "risque", "patrimoine", "pente_inconnue", "entoure"];
  const parDefaut = encoderParametres(parametres) === encoderParametres(PARAMETRES_DEFAUT);

  return (
    <>
      <p className="avis">Potentiel à vérifier : repérage automatique, sans visite ni lecture du règlement de zone.</p>
      <fieldset>
        <legend>Seuils</legend>
        <Curseur id="pot-surface" libelle="Surface minimale" valeur={parametres.surface_min} min={150} max={5000} pas={50} unite="m²" onChange={(v) => majParametres({ surface_min: v })} />
        {h && <Pourquoi source="Cerema, JNDF 2025" lien={h.hypotheses.surface_min.source}>{h.hypotheses.surface_min.justification}</Pourquoi>}
        <Curseur id="pot-bati" libelle="Part bâtie maximale" valeur={parametres.bati_max} min={0} max={29} pas={1} unite="%" onChange={(v) => majParametres({ bati_max: v })} />
        {h && <Pourquoi source="hypothèse UrbaScope">{h.hypotheses.bati_max.justification}</Pourquoi>}
        <Curseur id="pot-pente" libelle="Pente moyenne maximale" valeur={parametres.pente_max} min={0} max={100} pas={1} unite="%" onChange={(v) => majParametres({ pente_max: v })} />
        {parametres.pente_max >= 100 && <p className="aide">Pente non filtrée.</p>}
        {h && <Pourquoi source="hypothèse UrbaScope">{h.hypotheses.pente_max.justification}</Pourquoi>}
        <Curseur id="pot-largeur" libelle="Largeur utile minimale" valeur={parametres.largeur_min} min={0} max={50} pas={1} unite="m" onChange={(v) => majParametres({ largeur_min: v })} />
        {h?.hypotheses.largeur_min && <Pourquoi source="hypothèse UrbaScope">{h.hypotheses.largeur_min.justification}</Pourquoi>}
      </fieldset>
      <fieldset>
        <legend>Zones du PLUi</legend>
        {ZONES.map((z) => (
          <label key={z} className="case">
            <input type="checkbox" checked={parametres.zones.includes(z)} disabled={parametres.zones.length === 1 && parametres.zones.includes(z)}
              onChange={() => majParametres({ zones: basculer(parametres.zones, z) })} /> {LIBELLE_ZONE[z]}
          </label>
        ))}
        <p className="aide">Les zones A et N ne sont jamais retenues.</p>
      </fieldset>
      <fieldset>
        <legend>Exclure les parcelles</legend>
        {exclusions.map((c) => (
          <label key={c} className="case">
            <input type="checkbox" checked={parametres.exclure.includes(c)} onChange={() => majParametres({ exclure: basculer(parametres.exclure, c) })} /> {criteres[c] ?? c}
          </label>
        ))}
        <p className="aide">Un critère décoché n'exclut plus : il reste un point de vigilance sur la carte.</p>
      </fieldset>
      {!parDefaut && <button type="button" onClick={() => majParametres(PARAMETRES_DEFAUT)}>Revenir aux hypothèses par défaut</button>}

      <h3>Résultat</h3>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {!resultat && !erreur && <p role="status">Calcul…</p>}
      {resultat && (
        <>
          <p className="chiffre-cle"><strong>{nombre(resultat.total.nb)}</strong> parcelles, <strong>{nombre(resultat.total.surface_ha, 1)} ha</strong> de potentiel à vérifier.</p>
          <ul className="liste-simple">
            {VIGILANCE.filter((v) => resultat.vigilance[v.cle] > 0).map((v) => <li key={v.cle}>{nombre(resultat.vigilance[v.cle])} {v.libelle}</li>)}
          </ul>
          <div className="legende-panneau">
            <ul className="legende">
              <li><span className="pastille" style={{ background: COULEUR_SANS_VIGILANCE }} aria-hidden="true" />Sans point de vigilance</li>
              <li><span className="pastille" style={{ background: COULEUR_VIGILANCE }} aria-hidden="true" />Avec au moins un point de vigilance, hors servitude de risque</li>
            </ul>
          </div>
          {zoom < ZOOM_PARCELLES && <p className="avis" role="status">Zoomez au-delà du niveau {ZOOM_PARCELLES} pour voir les parcelles.</p>}
          <table className="tableau-regles">
            <thead><tr><th>Commune</th><th>Parcelles</th><th>Surface</th></tr></thead>
            <tbody>
              {resultat.communes.map((c) => (
                <tr key={c.insee}><td>{c.nom ?? c.insee}</td><td className="nombre">{nombre(c.nb)}</td><td className="nombre">{nombre(c.surface_ha, 1)} ha</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}

// Clic sur une parcelle candidate : indicateurs et lien vers la fiche de l'explorateur.
function useClicParcelle(carte: CarteML) {
  useEffect(() => {
    const cliquer = (e: MapLayerMouseEvent) => {
      const p = e.features?.[0]?.properties as Record<string, unknown> | undefined;
      if (!p) return;
      const oui = (k: string) => p[k] === true || p[k] === 1 || p[k] === "true";
      const points = VIGILANCE.filter((v) => oui(v.cle)).map((v) => `<li>${v.libelle}</li>`).join("");
      new Popup({ maxWidth: "300px" }).setLngLat(e.lngLat).setHTML(
        `<strong>Parcelle ${String(p.idu)}</strong><br>` +
        `${nombre(Number(p.surface_m2))} m², ${p.largeur_m} m de large, bâtie à ${p.bati_pct} %, pente ${oui("pente_inconnue") ? "inconnue" : `${p.pente_pct} %`}<br>` +
        `Zone ${String(p.zone_libelle)} (${String(p.typezone)})` +
        (points ? `<br>Points de vigilance :<ul>${points}</ul>` : "<br>Aucun point de vigilance relevé.") +
        `<br><a href="#espace=explorateur&idu=${encodeURIComponent(String(p.idu))}">Ouvrir la fiche de la parcelle</a>`,
      ).addTo(carte);
    };
    const curseur = () => { carte.getCanvas().style.cursor = "pointer"; };
    const normal = () => { carte.getCanvas().style.cursor = ""; };
    carte.on("click", "fon-pot", cliquer);
    carte.on("mouseenter", "fon-pot", curseur);
    carte.on("mouseleave", "fon-pot", normal);
    return () => {
      carte.off("click", "fon-pot", cliquer);
      carte.off("mouseenter", "fon-pot", curseur);
      carte.off("mouseleave", "fon-pot", normal);
    };
  }, [carte]);
}

type NomSecteur = "A" | "B";

function VueSecteurs({ parametres }: { parametres: Parametres }) {
  const carte = useCarte()!;
  const dessin = useRef<TerraDraw | null>(null);
  const enCours = useRef<NomSecteur>("A");
  const [formes, setFormes] = useState<Partial<Record<NomSecteur, { id: string | number; geom: Polygon }>>>({});
  const [actif, setActif] = useState<NomSecteur | null>(null);
  const [resultats, setResultats] = useState<ResultatSecteur[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    const d = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map: carte }),
      modes: [new TerraDrawPolygonMode({
        validation: (f) => ValidateNotSelfIntersecting(f),
        styles: {
          fillColor: (f) => (f.properties.secteur === "B" ? COULEURS_SECTEUR.B : COULEURS_SECTEUR.A),
          outlineColor: (f) => (f.properties.secteur === "B" ? COULEURS_SECTEUR.B : COULEURS_SECTEUR.A),
          fillOpacity: 0.15, outlineWidth: 3,
        },
      })],
    });
    d.start();
    d.on("finish", (id) => {
      const f = d.getSnapshotFeature(id);
      if (!f || f.geometry.type !== "Polygon") return;
      const nom = enCours.current;
      d.updateFeatureProperties(id, { secteur: nom });
      setFormes((avant) => {
        const ancien = avant[nom];
        if (ancien) d.removeFeatures([ancien.id]);
        return { ...avant, [nom]: { id, geom: f.geometry as Polygon } };
      });
      d.setMode("static");
      setActif(null);
    });
    dessin.current = d;
    return () => {
      d.stop();
      dessin.current = null;
    };
  }, [carte]);

  const dessiner = (nom: NomSecteur) => {
    enCours.current = nom;
    setActif(nom);
    dessin.current?.setMode("polygon");
  };
  const effacer = () => {
    dessin.current?.clear();
    setFormes({});
    setResultats(null);
  };

  useEffect(() => {
    const liste = (["A", "B"] as NomSecteur[]).filter((n) => formes[n]).map((n) => ({ nom: `Secteur ${n}`, geometrie: formes[n]!.geom }));
    if (!liste.length) return;
    setErreur(null);
    setResultats(null);
    secteurs(liste, parametres).then(setResultats).catch((e: Error) => setErreur(e.message));
  }, [formes, parametres]);

  const typezones = ["U", "AUc", "AUs", "A", "N"];
  return (
    <>
      <p className="aide">Dessinez un ou deux secteurs. Cliquez chaque sommet, puis cliquez le premier pour fermer le contour. Échap annule le tracé.</p>
      <div className="actions">
        {(["A", "B"] as NomSecteur[]).map((n) => (
          <button key={n} type="button" aria-pressed={actif === n} onClick={() => dessiner(n)}>
            <span className="pastille" style={{ background: COULEURS_SECTEUR[n] }} aria-hidden="true" /> {formes[n] ? `Redessiner le secteur ${n}` : `Dessiner le secteur ${n}`}
          </button>
        ))}
        <button type="button" onClick={effacer} disabled={!formes.A && !formes.B}>Effacer</button>
      </div>
      {actif && <p role="status">Tracé du secteur {actif} en cours.</p>}
      <p className="aide">Les secteurs se comparent avec les seuils de l'onglet Potentiel.</p>
      {MODE === "demo" && <p className="avis">Démo : seul le potentiel est calculé. Prix, zonage et bâti par secteur demandent la base, en mode complet.</p>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {resultats && (
        <div className="defilement" tabIndex={0} aria-label="Comparaison des secteurs">
        <table className="tableau-regles comparaison-secteurs">
          <thead><tr><th>Indicateur</th>{resultats.map((r) => <th key={r.nom}>{r.nom}</th>)}</tr></thead>
          <tbody>
            <tr><td>Surface</td>{resultats.map((r) => <td key={r.nom} className="nombre">{nombre(r.surface_ha, 1)} ha</td>)}</tr>
            <tr><td>Parcelles à vérifier</td>{resultats.map((r) => <td key={r.nom} className="nombre">{nombre(r.potentiel.nb)} ({nombre(r.potentiel.surface_ha, 2)} ha)</td>)}</tr>
            {resultats[0].zonage && typezones.filter((tz) => resultats.some((r) => r.zonage?.some((z) => z.typezone === tz && z.surface_m2 > 0))).map((tz) => (
              <tr key={tz}><td>Zone {tz}</td>{resultats.map((r) => {
                const s = r.zonage?.find((z) => z.typezone === tz)?.surface_m2 ?? 0;
                return <td key={r.nom} className="nombre">{nombre((100 * s) / (r.surface_ha * 1e4))} %</td>;
              })}</tr>
            ))}
            {resultats[0].bati && (
              <>
                <tr><td>Bâtiments</td>{resultats.map((r) => <td key={r.nom} className="nombre">{nombre(r.bati?.nb ?? 0)}</td>)}</tr>
                <tr><td>Emprise bâtie</td>{resultats.map((r) => <td key={r.nom} className="nombre">{nombre((100 * (r.bati?.emprise_m2 ?? 0)) / (r.surface_ha * 1e4), 1)} %</td>)}</tr>
                <tr><td>Hauteur médiane</td>{resultats.map((r) => <td key={r.nom} className="nombre">{r.bati?.hauteur_mediane != null ? `${nombre(r.bati.hauteur_mediane, 1)} m` : "sans donnée"}</td>)}</tr>
              </>
            )}
            {resultats[0].prix && TYPOLOGIES.map((t) => (
              <tr key={t}><td>{LIBELLE_TYPOLOGIE[t]}</td>{resultats.map((r) => {
                const g = r.prix?.find((x) => x.typologie === t);
                return <td key={r.nom} className="nombre">{g ? `${euros(g.prix_m2_median)} (${nombre(g.nb)})` : "< 5 ventes"}</td>;
              })}</tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
      {resultats?.[0].prix && <p className="aide">Prix : médianes 2021 à 2025, arrondies à 10 €/m², nombre de ventes entre parenthèses. « {"< 5 ventes"} » : médiane non diffusée. Un secteur fait au moins 1 ha.</p>}
    </>
  );
}

function VueMethode() {
  const h = useHypotheses();
  return (
    <div className="methode">
      <h3>Prix DVF</h3>
      <p>Source : DVF géolocalisées d'Etalab, mutations de 2021 à 2025. Une mutation compte une fois, même sur plusieurs lignes.</p>
      <p>Quatre types sont suivis : appartement ancien, appartement neuf vendu en VEFA, maison, terrain à bâtir.</p>
      <p>Sont écartées : les ventes de plusieurs logements, les locaux d'activité, les échanges et adjudications, les surfaces aberrantes. Les prix au m² hors du 1er et du 99e centile de chaque type sont aussi écartés.</p>
      <p>Le prix au m² rapporte la valeur foncière à la surface bâtie, ou à la surface du terrain pour un terrain à bâtir. Il inclut les dépendances vendues avec le bien.</p>
      <p>Un groupe compte au moins 5 ventes. Sinon, il n'est ni affiché ni exporté. Seule la médiane est diffusée.</p>
      <h3>Potentiel foncier</h3>
      <p>La méthode suit les étapes des gisements fonciers du Cerema, en version simplifiée. Elle part des parcelles cadastrales en zone U ou AU.</p>
      <ol>
        <li>Zone dominante de la parcelle dans le PLUi.</li>
        <li>Surface et part bâtie, d'après les bâtiments de la BD TOPO.</li>
        <li>Pente moyenne, calculée sur le RGE ALTI à 5 m.</li>
        <li>Largeur utile : diamètre du plus grand cercle inscrit dans la parcelle. Une parcelle trouée, qui entoure d'autres parcelles, est écartée.</li>
        <li>Retrait des parcs, équipements, parkings et cimetières de la BD TOPO, s'ils couvrent plus de la moitié de la parcelle.</li>
        <li>Retrait des prescriptions d'inconstructibilité et des emplacements réservés du PLUi.</li>
        <li>Points de vigilance : OAP, protections paysagères, servitudes de risque et de patrimoine.</li>
      </ol>
      {h && (
        <>
          <h3>Hypothèses par défaut</h3>
          <ul>
            <li>Surface minimale {String(h.hypotheses.surface_min.defaut)} m² : {h.hypotheses.surface_min.justification} <a href={h.hypotheses.surface_min.source} target="_blank" rel="noreferrer">Cerema, JNDF 2025</a>.</li>
            <li>Part bâtie inférieure à {String(h.hypotheses.bati_max.defaut)} % : {h.hypotheses.bati_max.justification} <a href={h.hypotheses.bati_max.source} target="_blank" rel="noreferrer">Fiche UrbanSIMUL</a>.</li>
            <li>Pente inférieure à {String(h.hypotheses.pente_max.defaut)} % : {h.hypotheses.pente_max.justification}</li>
            <li>Largeur d'au moins {String(h.hypotheses.largeur_min.defaut)} m : {h.hypotheses.largeur_min.justification}</li>
            <li>Zones : {h.hypotheses.zones.justification} {h.hypotheses.zones.source}.</li>
          </ul>
        </>
      )}
      <h3>Limites</h3>
      <ul>
        <li>Une parcelle n'est pas une unité foncière : deux parcelles voisines d'un même propriétaire ne sont pas regroupées. Les fichiers fonciers, qui le permettraient, ne sont pas en accès libre.</li>
        <li>Les espaces communs d'un ensemble collectif restent en partie retenus, quand ils ne sont pas troués. Le registre des copropriétés (RNIC) ne renseigne la parcelle que pour 65 % des copropriétés, selon le Cerema.</li>
        <li>La division parcellaire d'un terrain bâti n'est pas repérée : seules les parcelles presque nues sont retenues.</li>
        <li>Le règlement de chaque zone n'est pas lu. Hauteur, emprise et reculs peuvent rendre un terrain inconstructible.</li>
        <li>Les périmètres OAP 18-05 touchent toutes les parcelles U et AU du PLUi : ils ne sont pas signalés.</li>
        <li>Les servitudes PM1 couvrent plus de 95 % du territoire de 18 communes sur 49 : elles ne colorent pas la carte. Le zonage réglementaire des plans de prévention relève de l'espace Risques.</li>
        <li>La BD TOPO date ses bâtiments à sa dernière mise à jour. Un chantier récent peut manquer.</li>
        <li>Les médianes d'un secteur dessiné sont arrondies et soumises au seuil de 5 ventes. Le risque de déduire une vente en comparant deux secteurs voisins est réduit, pas supprimé.</li>
      </ul>
    </div>
  );
}
