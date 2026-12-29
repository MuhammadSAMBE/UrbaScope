import type { Feature, FeatureCollection, Point } from "geojson";
import type { GeoJSONSource, Map as CarteML, MapLayerMouseEvent } from "maplibre-gl";
import { Popup } from "maplibre-gl";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { MajEtat } from "../App";
import { urlSource, useCarte } from "../carte/Carte";
import { LIBELLES_TYPEZONE } from "../carte/couleurs";
import { Barres } from "../composants/Barres";
import { PiedCarte } from "../composants/PiedCarte";
import { MENTION, MODE } from "../config";
import { communes, fiche, type Commune, type Fiche } from "../donnees/acces";
import {
  FICHIERS, STATUTS, alertes, carreaux, detailDossier, listeDossiers, majoration, parCommune, precision, regles,
  type Carreau, type DetailDossier, type Fichier, type ListeDossiers, type LigneCommune, type Precision, type Regles, type Statut,
} from "../donnees/ads";
import type { EtatVue } from "../etat/url";
import { Pourquoi, Question } from "../composants/Explication";
const METHODES = "https://github.com/MuhammadSAMBE/UrbaScope/blob/main/docs/methodes.md";

const COUCHES_EXPLORATEUR = ["zonage-fond", "zonage-libelle", "psc-surf", "psc-surf-contour", "psc-lin", "psc-pct", "sup-fond", "sup-contour", "parcelle-contour"];
const COUCHES = { autorisations: ["ads-sitadel"], instruction: ["ads-dossier", "ads-dossier-choisi"], renseignements: ["ads-parcelle", "ads-parcelle-choisie"] };
const ANNEES = Array.from({ length: 14 }, (_, i) => 2013 + i);
// Paul Tol « vibrant » : quatre statuts distincts pour les daltoniens.
const COULEUR_STATUT: Record<Statut, string> = { incomplet: "#EE7733", "en instruction": "#0077BB", "en consultation": "#33BBEE", "décidé": "#BBBBBB" };
const nombre = (n: number) => n.toLocaleString("fr-FR");
const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "");

function ajouterCouches(carte: CarteML) {
  if (carte.getSource("ads-carreaux")) return;
  const vide: FeatureCollection = { type: "FeatureCollection", features: [] };
  carte.addSource("ads-carreaux", { type: "geojson", data: vide });
  carte.addSource("ads-dossiers", { type: "geojson", data: vide });
  // Cercles proportionnels : la surface du cercle suit la valeur, d'où la racine carrée.
  carte.addLayer({
    id: "ads-sitadel", type: "circle", source: "ads-carreaux", layout: { visibility: "none" },
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, ["*", 0.8, ["sqrt", ["get", "valeur"]]], 14, ["*", 3, ["sqrt", ["get", "valeur"]]]],
      "circle-color": "#4477AA", "circle-opacity": 0.55, "circle-stroke-color": "#ffffff", "circle-stroke-width": 0.8,
    },
  });
  carte.addLayer({
    id: "ads-dossier", type: "circle", source: "ads-dossiers", layout: { visibility: "none" },
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 3, 15, 7],
      "circle-color": ["match", ["get", "statut"], ...Object.entries(COULEUR_STATUT).flat(), "#888888"] as never,
      "circle-stroke-color": ["case", ["<=", ["coalesce", ["get", "jours_restants"], 99], 15], "#CC3311", "#ffffff"],
      "circle-stroke-width": ["case", ["<=", ["coalesce", ["get", "jours_restants"], 99], 15], 2.5, 1],
    },
  });
  carte.addLayer({ id: "ads-dossier-choisi", type: "circle", source: "ads-dossiers", filter: ["==", ["get", "id"], -1], layout: { visibility: "none" },
    paint: { "circle-radius": 12, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#FFD400", "circle-stroke-width": 4 } });
  const parcelles = { source: urlSource("parcelle"), "source-layer": "parcelle" };
  carte.addLayer({ id: "ads-parcelle", type: "fill", ...parcelles, minzoom: 15, layout: { visibility: "none" }, paint: { "fill-color": "#000000", "fill-opacity": 0.01, "fill-outline-color": "#555555" } });
  carte.addLayer({ id: "ads-parcelle-choisie", type: "line", ...parcelles, filter: ["==", ["get", "idu"], ""], layout: { visibility: "none" }, paint: { "line-color": "#FFD400", "line-width": 4 } });
}

function visibilite(carte: CarteML, ids: string[], visible: boolean) {
  for (const id of ids) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
}

interface Props { etat: EtatVue; maj: MajEtat }

export function Ads({ etat, maj }: Props) {
  const carte = useCarte()!;
  const cible = document.getElementById("panneau-contenu");
  const [pret, setPret] = useState(false);
  const onglet = (["autorisations", "instruction", "renseignements"] as const).find((o) => o === etat.onglet) ?? "autorisations";

  useEffect(() => {
    ajouterCouches(carte);
    setPret(true);
    const masquees = COUCHES_EXPLORATEUR.filter((id) => carte.getLayer(id) && carte.getLayoutProperty(id, "visibility") !== "none");
    visibilite(carte, masquees, false);
    return () => {
      visibilite(carte, Object.values(COUCHES).flat(), false);
      visibilite(carte, masquees, true);
    };
  }, [carte]);

  useEffect(() => {
    for (const [o, ids] of Object.entries(COUCHES)) visibilite(carte, ids, o === onglet);
  }, [carte, onglet]);

  return (
    <>
      {cible && createPortal(
        <div className="ads">
          <h1>Droit des sols</h1>
          <Question question="Que construit-on, et où ?" pour="service instructeur" />
          <p className="mention">{MENTION}</p>
          <div className="onglets" role="tablist" aria-label="Vues du droit des sols">
            {[["autorisations", "Autorisations"], ["instruction", "Instruction (fictif)"], ["renseignements", "Renseignements"]].map(([id, lib]) => (
              <button key={id} type="button" role="tab" aria-selected={onglet === id} className={onglet === id ? "actif" : ""} onClick={() => maj({ onglet: id })}>{lib}</button>
            ))}
          </div>
          {pret && onglet === "autorisations" && <VueAutorisations etat={etat} maj={maj} />}
          {pret && onglet === "instruction" && <VueInstruction />}
          {pret && onglet === "renseignements" && <VueRenseignements etat={etat} maj={maj} />}
        </div>,
        cible,
      )}
      <PiedCarte ids={onglet === "autorisations" ? ["sdes_sitadel", "etalab_cadastre"] : ["gpu_plui", "gpu_sup", "etalab_cadastre"]} />
    </>
  );
}

function VueAutorisations({ etat, maj }: Props) {
  const carte = useCarte()!;
  const [fichier, setFichier] = useState<Fichier>("logements");
  const [mesure, setMesure] = useState<"nb" | "nb_lgt">("nb_lgt");
  const [cumul, setCumul] = useState(false);
  const [lecture, setLecture] = useState(false);
  const [donnees, setDonnees] = useState<FeatureCollection<Point, Carreau> | null>(null);
  const [lignes, setLignes] = useState<LigneCommune[]>([]);
  const [prec, setPrec] = useState<Precision | null>(null);
  const [listeCommunes, setListeCommunes] = useState<Commune[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const annee = etat.annee && ANNEES.includes(etat.annee) ? etat.annee : 2025;
  const mesureEffective = fichier === "logements" ? mesure : "nb";

  useEffect(() => {
    precision().then(setPrec).catch(() => undefined);
    communes().then(setListeCommunes).catch(() => undefined);
  }, []);
  useEffect(() => {
    setDonnees(null);
    let actif = true;
    carreaux(fichier).then((d) => actif && setDonnees(d)).catch(() => setErreur("Autorisations indisponibles. Lancez make charger."));
    parCommune(fichier).then((l) => actif && setLignes(l)).catch(() => setLignes([]));
    return () => { actif = false; };
  }, [fichier]);

  // Agrégation dans le navigateur : année seule, ou cumul depuis 2013 par carreau.
  useEffect(() => {
    if (!donnees) return;
    const parCarreau = new Map<string, Feature<Point, { valeur: number; nb: number }>>();
    for (const f of donnees.features) {
      const a = f.properties.annee;
      if (cumul ? a > annee : a !== annee) continue;
      const cle = f.geometry.coordinates.join(",");
      const e = parCarreau.get(cle) ?? { type: "Feature" as const, geometry: f.geometry, properties: { valeur: 0, nb: 0 } };
      e.properties.valeur += f.properties[mesureEffective];
      e.properties.nb += f.properties.nb;
      parCarreau.set(cle, e);
    }
    (carte.getSource("ads-carreaux") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: [...parCarreau.values()].filter((f) => f.properties.valeur > 0) });
  }, [carte, donnees, annee, cumul, mesureEffective]);

  // Lecture animée : une année par seconde, arrêt en fin de série. Désactivée si l'utilisateur limite les animations.
  const sansAnimation = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (!lecture) return;
    const t = setInterval(() => {
      const suivante = annee + 1;
      if (suivante > ANNEES[ANNEES.length - 1]) setLecture(false);
      else maj({ annee: suivante });
    }, 1000);
    return () => clearInterval(t);
  }, [lecture, annee, maj]);

  useEffect(() => {
    const bulle = new Popup({ closeButton: false, closeOnClick: false });
    const bouger = (e: MapLayerMouseEvent) => {
      const p = e.features?.[0]?.properties as { valeur: number; nb: number } | undefined;
      if (!p) return;
      const texte = mesureEffective === "nb_lgt" ? `${nombre(p.valeur)} logements, ${nombre(p.nb)} autorisations` : `${nombre(p.nb)} autorisations`;
      bulle.setLngLat(e.lngLat).setHTML(`Carreau de 200 m<br>${texte}`).addTo(carte);
    };
    const sortir = () => bulle.remove();
    carte.on("mousemove", "ads-sitadel", bouger);
    carte.on("mouseleave", "ads-sitadel", sortir);
    return () => { carte.off("mousemove", "ads-sitadel", bouger); carte.off("mouseleave", "ads-sitadel", sortir); bulle.remove(); };
  }, [carte, mesureEffective]);

  const serie = useMemo(() => ANNEES.map((a) => [a, lignes.filter((l) => l.annee === a && (!etat.commune || l.insee === etat.commune)).reduce((s, l) => s + l[mesureEffective], 0)] as [number, number]), [lignes, etat.commune, mesureEffective]);
  const totalAnnee = serie.find((p) => p[0] === annee)?.[1] ?? 0;
  const unite = mesureEffective === "nb_lgt" ? "logements" : "autorisations";
  const precFichier = prec?.precision.filter((p) => p.fichier === fichier) ?? [];
  const totalPrec = precFichier.reduce((s, p) => s + p.nb, 0);
  const nomCommune = listeCommunes.find((c) => c.insee === etat.commune)?.nom;

  return (
    <>
      <fieldset>
        <legend>Autorisations délivrées (Sitadel)</legend>
        <label className="ligne">Liste
          <select value={fichier} onChange={(e) => setFichier(e.target.value as Fichier)}>
            {FICHIERS.map((f) => <option key={f.id} value={f.id}>{f.libelle}</option>)}
          </select>
        </label>
        {fichier === "logements" && (
          <label className="ligne">Mesure
            <select value={mesure} onChange={(e) => setMesure(e.target.value as "nb" | "nb_lgt")}>
              <option value="nb_lgt">Logements autorisés</option>
              <option value="nb">Nombre d'autorisations</option>
            </select>
          </label>
        )}
        <label className="ligne">Commune
          <select value={etat.commune ?? ""} onChange={(e) => maj({ commune: e.target.value || null })}>
            <option value="">Les 49 communes</option>
            {listeCommunes.map((c) => <option key={c.insee} value={c.insee}>{c.nom}</option>)}
          </select>
        </label>
      </fieldset>

      <div className="frise">
        <button type="button" aria-pressed={lecture} disabled={sansAnimation} onClick={() => { if (!lecture && annee >= 2026) maj({ annee: 2013 }); setLecture(!lecture); }}>
          {lecture ? "Pause" : "Lecture"}
        </button>
        <label className="curseur" htmlFor="ads-annee">
          <span>Année d'autorisation : <strong>{annee}</strong>{annee === 2026 ? " (jusqu'en octobre)" : ""}</span>
          <input id="ads-annee" type="range" min={2013} max={2026} step={1} value={annee} onChange={(e) => { setLecture(false); maj({ annee: Number(e.target.value) }); }} />
        </label>
        <label className="case"><input type="checkbox" checked={cumul} onChange={(e) => setCumul(e.target.checked)} /> Cumul depuis 2013</label>
      </div>
      {sansAnimation && <p className="aide">Lecture animée désactivée : votre système demande de limiter les animations.</p>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {!donnees && !erreur && <p role="status">Chargement…</p>}
      <p className="chiffre-cle" aria-live="polite"><strong>{nombre(totalAnnee)}</strong> {unite} en {annee}{nomCommune ? `, ${nomCommune}` : ", 49 communes"}.</p>

      <Barres titre={`${unite} par année${nomCommune ? `, ${nomCommune}` : ""}`} unite={unite} points={serie} choisi={annee} onChoix={(a) => maj({ annee: a })} />

      <div className="legende-panneau">
        <strong>Carreaux de 200 m</strong>
        <ul className="legende legende-cercles">
          {[1, 10, 50].map((v) => <li key={v}><span className="cercle" style={{ width: 2 * 3 * Math.sqrt(v), height: 2 * 3 * Math.sqrt(v) }} aria-hidden="true" />{nombre(v)} {unite}</li>)}
        </ul>
        <p className="aide">Surface du cercle proportionnelle à la valeur. Ni adresse ni référence cadastrale.</p>
        <Pourquoi source="méthodes d'UrbaScope, grille de 200 m" lien={METHODES}>
          Le carreau de 200 m montre où l'on construit sans désigner un terrain ni un pétitionnaire. Un carreau peut ne compter qu'une autorisation.
        </Pourquoi>
      </div>

      <h3>Précision de la localisation</h3>
      {totalPrec > 0 && (
        <table>
          <thead><tr><th>Localisée à</th><th>Autorisations</th><th>Part</th></tr></thead>
          <tbody>
            {(["parcelle", "section", "commune"] as const).map((p) => {
              const n = precFichier.find((x) => x.precision === p)?.nb ?? 0;
              return <tr key={p}><td>{p === "parcelle" ? "la parcelle" : p === "section" ? "la section seule" : "la commune seule"}</td><td className="nombre">{nombre(n)}</td><td className="nombre">{Math.round((100 * n) / totalPrec)} %</td></tr>;
            })}
          </tbody>
        </table>
      )}
      <p className="aide">
        Sitadel donne la référence cadastrale au dépôt. Une construction divise souvent la parcelle : l'ancien numéro disparaît du cadastre actuel.
        L'autorisation est alors placée en un point intérieur à sa section. Les autorisations localisées à la commune seule sont hors de la carte.
      </p>
    </>
  );
}

function VueInstruction() {
  const carte = useCarte()!;
  const [liste, setListe] = useState<ListeDossiers | null>(null);
  const [filtre, setFiltre] = useState<Statut | null>(null);
  const [alerte, setAlerte] = useState(false);
  const [choisi, setChoisi] = useState<number | null>(null);
  const [detail, setDetail] = useState<DetailDossier | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => { listeDossiers().then(setListe).catch(() => setErreur("Dossiers indisponibles. Lancez make charger.")); }, []);
  const visibles = useMemo(() => (liste?.dossiers ?? []).filter((d) => (!filtre || d.statut === filtre) && (!alerte || (d.jours_restants !== null && d.jours_restants <= 15))), [liste, filtre, alerte]);

  useEffect(() => {
    (carte.getSource("ads-dossiers") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: visibles.map((d) => ({ type: "Feature", geometry: { type: "Point", coordinates: [d.lon, d.lat] }, properties: { id: d.id, statut: d.statut, jours_restants: d.jours_restants, numero: d.numero } })),
    });
  }, [carte, visibles]);

  useEffect(() => {
    if (carte.getLayer("ads-dossier-choisi")) carte.setFilter("ads-dossier-choisi", ["==", ["get", "id"], choisi ?? -1]);
    setDetail(null);
    let actif = true;
    if (choisi) detailDossier(choisi).then((d) => actif && setDetail(d)).catch(() => setErreur("Dossier indisponible."));
    return () => { actif = false; };
  }, [carte, choisi]);

  useEffect(() => {
    const cliquer = (e: MapLayerMouseEvent) => { const id = e.features?.[0]?.properties?.id; if (id) setChoisi(Number(id)); };
    const curseur = () => { carte.getCanvas().style.cursor = "pointer"; };
    const normal = () => { carte.getCanvas().style.cursor = ""; };
    carte.on("click", "ads-dossier", cliquer);
    carte.on("mouseenter", "ads-dossier", curseur);
    carte.on("mouseleave", "ads-dossier", normal);
    return () => { carte.off("click", "ads-dossier", cliquer); carte.off("mouseenter", "ads-dossier", curseur); carte.off("mouseleave", "ads-dossier", normal); };
  }, [carte]);

  const parStatut = (s: Statut) => liste?.dossiers.filter((d) => d.statut === s).length ?? 0;
  const enAlerte = liste?.dossiers.filter((d) => d.jours_restants !== null && d.jours_restants <= 15).length ?? 0;

  return (
    <>
      <p className="avis" role="note"><strong>Données fictives.</strong> {liste?.avertissement ?? "Dossiers générés pour la démonstration."}</p>
      {liste?.date_reference && <p className="aide">Situation au {date(liste.date_reference)}, date de génération des dossiers. Les jours restants sont comptés à cette date.</p>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {!liste && !erreur && <p role="status">Chargement…</p>}
      <div className="compteurs" role="group" aria-label="Dossiers par statut">
        {STATUTS.map((s) => (
          <button key={s} type="button" aria-pressed={filtre === s} onClick={() => setFiltre(filtre === s ? null : s)}>
            <span className="pastille" style={{ background: COULEUR_STATUT[s] }} aria-hidden="true" />{s} <strong>{parStatut(s)}</strong>
          </button>
        ))}
        <button type="button" aria-pressed={alerte} onClick={() => setAlerte(!alerte)}>
          <span className="pastille alerte" aria-hidden="true" />délai à 15 jours ou dépassé <strong>{enAlerte}</strong>
        </button>
      </div>

      {detail && <FicheDossier d={detail} onFermer={() => setChoisi(null)} />}

      <h3>Dossiers ({visibles.length})</h3>
      <ul className="liste-anomalies">
        {visibles.slice(0, 80).map((d) => (
          <li key={d.id} className={choisi === d.id ? "survol" : ""}>
            <button type="button" className="lien" onClick={() => { setChoisi(d.id); carte.flyTo({ center: [d.lon, d.lat], zoom: Math.max(carte.getZoom(), 15) }); }}>
              <span className="pastille" style={{ background: COULEUR_STATUT[d.statut] }} aria-hidden="true" /> {d.numero}
            </button>{" "}
            {d.objet}
            <span className="aide"> {d.commune}, {d.statut}{d.decision ? ` : ${d.decision}` : ""}
              {d.jours_restants !== null && <strong className={d.jours_restants <= 15 ? "retard" : ""}> {d.jours_restants < 0 ? `délai dépassé de ${-d.jours_restants} j, décision tacite à vérifier` : `${d.jours_restants} j restants`}</strong>}
            </span>
          </li>
        ))}
      </ul>
      {visibles.length > 80 && <p className="aide">80 premiers dossiers affichés, triés par urgence. Filtrez pour réduire la liste.</p>}
    </>
  );
}

function FicheDossier({ d, onFermer }: { d: DetailDossier; onFermer: () => void }) {
  return (
    <section className="explication" aria-label={`Dossier ${d.numero}`}>
      <div className="actions"><strong>{d.numero}</strong><span className="etiquette">fictif</span><button type="button" onClick={onFermer}>Fermer</button></div>
      <p>{d.objet}. {d.commune}, parcelle {d.idu}.</p>
      <p>
        Délai : {d.delai_mois} mois{d.majoration_mois ? ` + ${d.majoration_mois} mois (${d.motif_majoration})` : ""}
        {d.date_complet ? `, à compter du dossier complet le ${date(d.date_complet)}. Date limite : ${date(d.date_limite)}.` : ". Le délai ne court pas : dossier incomplet."}
      </p>
      <ol className="etapes">
        {d.evenements.map((e, i) => <li key={i}><span className="aide">{date(e.date_evenement)}</span> {e.libelle}</li>)}
      </ol>
      {d.consultations.length > 0 && (
        <>
          <strong>Consultations</strong>
          <ul className="liste-simple">
            {d.consultations.map((c, i) => <li key={i}>{c.service} ({c.motif}) : {c.avis ? `avis ${c.avis} le ${date(c.date_avis)}` : "avis attendu"}</li>)}
          </ul>
        </>
      )}
      <p className="aide">Délais de droit commun : code de l'urbanisme, articles R423-23 et R423-24. Sans décision à la date limite, le silence vaut en général accord tacite.</p>
    </section>
  );
}

function VueRenseignements({ etat, maj }: Props) {
  const carte = useCarte()!;
  const [f, setF] = useState<Fiche | null>(null);
  const [r, setR] = useState<Regles | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [saisie, setSaisie] = useState(etat.idu ?? "");

  useEffect(() => { regles().then(setR).catch(() => setErreur("Règles d'alerte indisponibles.")); }, []);
  useEffect(() => {
    if (carte.getLayer("ads-parcelle-choisie")) carte.setFilter("ads-parcelle-choisie", ["==", ["get", "idu"], etat.idu ?? ""]);
    setF(null);
    setErreur(null);
    let actif = true;
    if (etat.idu) fiche(etat.idu).then((x) => {
      if (!actif) return;
      setF(x);
      setSaisie(etat.idu ?? "");
      // Après une saisie, la parcelle peut être hors de vue ; après un clic, on ne bouge pas la carte.
      const [x0, y0, x1, y1] = x.parcelle.bbox;
      if (carte.getZoom() < 15 || !carte.getBounds().contains([(x0 + x1) / 2, (y0 + y1) / 2])) carte.fitBounds(x.parcelle.bbox, { padding: 80, maxZoom: 18, duration: 600 });
    }).catch((e: Error) => setErreur(e.message));
    return () => { actif = false; };
  }, [carte, etat.idu]);
  useEffect(() => {
    const cliquer = (e: MapLayerMouseEvent) => { const idu = e.features?.[0]?.properties?.idu; if (idu) maj({ idu: String(idu) }); };
    carte.on("click", "ads-parcelle", cliquer);
    return () => { carte.off("click", "ads-parcelle", cliquer); };
  }, [carte, maj]);

  const liste = f && r ? alertes(f, r) : [];
  const maj1 = f && r ? majoration(f, r) : false;
  return (
    <>
      <p className="aide">Cliquez une parcelle sur la carte, au-delà du zoom 15, ou saisissez son identifiant.</p>
      <form className="ligne" onSubmit={(e) => { e.preventDefault(); const v = saisie.replace(/\s/g, "").toUpperCase(); if (/^\d{5}[0-9A-Z]{3}[0-9A-Z]{2}\d{4}$/.test(v)) maj({ idu: v }); else setErreur("Identifiant attendu sur 14 caractères, par exemple 38185000AI0242."); }}>
        <label htmlFor="ads-idu">Parcelle</label>
        <input id="ads-idu" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder="38185000AI0242" />
        <button type="submit">Afficher</button>
      </form>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {etat.idu && !f && !erreur && <p role="status">Chargement…</p>}
      {f && (
        <section aria-label="Fiche de renseignements d'urbanisme">
          <h3>{f.parcelle.commune}, section {f.parcelle.section} n° {f.parcelle.numero}</h3>
          <p className="aide">{nombre(f.parcelle.surface_sig_m2)} m² calculés{f.parcelle.contenance ? `, contenance cadastrale ${nombre(f.parcelle.contenance)} m²` : ""}.</p>
          <strong>Zonage</strong>
          <ul className="liste-simple">
            {f.zones.map((z) => <li key={z.libelle}>{z.libelle} ({LIBELLES_TYPEZONE[z.typezone] ?? z.typezone}), {Math.round(100 * z.part)} % {z.urlfic && <a href={z.urlfic} target="_blank" rel="noreferrer">règlement</a>}</li>)}
          </ul>
          <strong>Points d'attention pour l'instruction</strong>
          {liste.length === 0 && <p>Aucune servitude ni prescription relevée qui appelle une alerte.</p>}
          <ul className="alertes">
            {liste.map((a, i) => <li key={i}><span className="etiquette">{a.code}</span> {a.texte}{a.nom ? <span className="aide"> {a.nom}</span> : null}</li>)}
          </ul>
          {r && (
            <>
              <strong>Délais d'instruction indicatifs</strong>
              <table>
                <thead><tr><th>Demande</th><th>Délai</th></tr></thead>
                <tbody>
                  {Object.entries(r.delais).map(([t, v]) => <tr key={t}><td>{v.libelle}</td><td className="nombre">{v.mois + (maj1 ? 1 : 0)} mois</td></tr>)}
                </tbody>
              </table>
              <p className="aide">{r.references}{maj1 ? " Majoration d'un mois appliquée : abords de monument historique ou site patrimonial remarquable." : ""}</p>
            </>
          )}
          <p className="avis">Fiche d'information sans valeur de certificat d'urbanisme.</p>
          <a className="bouton" href={`#espace=explorateur&idu=${f.parcelle.idu}`}>Ouvrir la fiche complète et l'export PDF</a>
        </section>
      )}
      {MODE === "demo" && <p className="aide">Démo : la sélection d'une parcelle sur la carte passe par la saisie de l'identifiant, ou le clic au-delà du zoom 15.</p>}
    </>
  );
}
