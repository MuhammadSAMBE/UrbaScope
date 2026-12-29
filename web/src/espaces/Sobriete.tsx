import type { Map as CarteML, MapLayerMouseEvent } from "maplibre-gl";
import { Popup } from "maplibre-gl";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { MajEtat } from "../App";
import { urlSource, useCarte } from "../carte/Carte";
import { Graphe, type SerieGraphe } from "../composants/Graphe";
import { PiedCarte } from "../composants/PiedCarte";
import { MENTION } from "../config";
import {
  CLASSES_ENVELOPPE, USAGES, communesConso, flux, textes, trajectoire,
  type BilanCommune, type Communes, type Flux, type Textes, type Usage,
} from "../donnees/sobriete";
import type { EtatVue } from "../etat/url";
import { Pourquoi, Question } from "../composants/Explication";

const COUCHES = ["sob-fond", "sob-contour", "sob-survol"];
const COUCHES_EXPLORATEUR = ["zonage-fond", "zonage-libelle", "zonage-contour", "psc-surf", "psc-surf-contour", "psc-lin", "psc-pct", "sup-fond", "sup-contour", "parcelle-contour"];
// Paul Tol « muted » : six destinations distinctes pour les daltoniens.
const COULEUR_USAGE: Record<Usage, string> = { habitat: "#CC6677", activite: "#332288", mixte: "#DDCC77", route: "#888888", fer: "#44AA99", inconnu: "#DDDDDD" };
// Jaune-orange-brun de Paul Tol, quatre classes ; gris pour une valeur absente.
const SEQUENTIEL = ["#FEE391", "#FB9A29", "#CC4C02", "#662506"];
const SANS_VALEUR = "#BBBBBB";
const ha = (n: number | null | undefined) => (n === null || n === undefined ? "" : `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ha`);
const nb = (n: number | null | undefined) => (n === null || n === undefined ? "" : n.toLocaleString("fr-FR"));
const ecart = (a: number | null, b: number | null) => (a === null || b === null ? null : b - a);
const signe = (n: number | null) => (n === null ? "" : `${n > 0 ? "+" : ""}${n.toLocaleString("fr-FR")}`);

type Onglet = "consommation" | "trajectoire" | "comparaison" | "textes";
interface Indicateur { titre: string; valeur: (c: BilanCommune) => number | null; seuils: number[]; libelles: string[]; unite: string }

/** Quartiles arrondis à deux chiffres significatifs : des bornes lisibles dans la légende. */
export function quartiles(valeurs: number[]): number[] {
  const v = valeurs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length < 4) return [];
  const arrondi = (x: number) => (x === 0 ? 0 : Number(x.toPrecision(2)));
  return [...new Set([0.25, 0.5, 0.75].map((q) => arrondi(v[Math.floor(q * v.length)])))];
}

function indicateur(onglet: Onglet, communes: BilanCommune[]): Indicateur {
  if (onglet === "trajectoire" || onglet === "textes") {
    return { titre: "Part de l'enveloppe indicative 2021-2031 consommée au 1er janvier 2025", valeur: (c) => c.part_enveloppe_pct,
      seuils: CLASSES_ENVELOPPE.slice(0, 3).map((c) => c.max), libelles: CLASSES_ENVELOPPE.map((c) => c.libelle), unite: "%" };
  }
  if (onglet === "comparaison") {
    const valeur = (c: BilanCommune) => c.m2_habitat_par_logement;
    const s = quartiles(communes.map(valeur).filter((x): x is number => x !== null));
    return { titre: "m² d'espaces NAF consommés pour l'habitat par logement supplémentaire, 2012 à 2023", valeur, seuils: s, libelles: libellesClasses(s, "m²"), unite: "m²" };
  }
  const valeur = (c: BilanCommune) => c.ref_pour_100ha;
  const s = quartiles(communes.map(valeur));
  return { titre: "Hectares consommés de 2011 à 2021 pour 100 ha de commune", valeur, seuils: s, libelles: libellesClasses(s, "ha"), unite: "ha pour 100 ha" };
}

function libellesClasses(s: number[], u: string): string[] {
  if (!s.length) return [];
  const f = (x: number) => x.toLocaleString("fr-FR");
  return [`moins de ${f(s[0])} ${u}`, ...s.slice(1).map((x, i) => `${f(s[i])} à ${f(x)} ${u}`), `${f(s[s.length - 1])} ${u} et plus`];
}

const classe = (v: number | null, seuils: number[]) => (v === null ? -1 : seuils.filter((s) => v >= s).length);

function ajouterCouches(carte: CarteML) {
  if (carte.getLayer("sob-fond")) return;
  const src = { source: urlSource("commune"), "source-layer": "commune" };
  carte.addLayer({ id: "sob-fond", type: "fill", ...src, paint: { "fill-color": SANS_VALEUR, "fill-opacity": 0.8 } });
  carte.addLayer({ id: "sob-contour", type: "line", ...src, paint: { "line-color": "#ffffff", "line-width": 0.8 } });
  carte.addLayer({ id: "sob-survol", type: "line", ...src, filter: ["==", ["get", "insee"], ""], paint: { "line-color": "#1d3557", "line-width": 3 } });
}

interface Props { etat: EtatVue; maj: MajEtat }

export function Sobriete({ etat, maj }: Props) {
  const carte = useCarte()!;
  const cible = document.getElementById("panneau-contenu");
  const onglet = (["consommation", "trajectoire", "comparaison", "textes"] as const).find((o) => o === etat.onglet) ?? "consommation";
  const [donnees, setDonnees] = useState<Communes | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  const focus = survol ?? etat.commune;

  useEffect(() => {
    ajouterCouches(carte);
    const masquees = COUCHES_EXPLORATEUR.filter((id) => carte.getLayer(id) && carte.getLayoutProperty(id, "visibility") !== "none");
    for (const id of masquees) carte.setLayoutProperty(id, "visibility", "none");
    for (const id of COUCHES) carte.setLayoutProperty(id, "visibility", "visible");
    return () => {
      for (const id of COUCHES) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", "none");
      for (const id of masquees) carte.setLayoutProperty(id, "visibility", "visible");
    };
  }, [carte]);
  useEffect(() => { communesConso().then(setDonnees).catch(() => setErreur("Consommation d'espaces indisponible. Lancez make charger.")); }, []);

  const ind = useMemo(() => indicateur(onglet, donnees?.communes ?? []), [onglet, donnees]);

  useEffect(() => {
    if (!donnees || !carte.getLayer("sob-fond")) return;
    const branches = donnees.communes.flatMap((c) => {
      const k = classe(ind.valeur(c), ind.seuils);
      return [c.insee, k < 0 ? SANS_VALEUR : SEQUENTIEL[k]];
    });
    carte.setPaintProperty("sob-fond", "fill-color", ["match", ["get", "insee"], ...branches, SANS_VALEUR] as never);
  }, [carte, donnees, ind]);

  useEffect(() => {
    if (carte.getLayer("sob-survol")) carte.setFilter("sob-survol", ["==", ["get", "insee"], focus ?? ""]);
  }, [carte, focus]);

  useEffect(() => {
    const bulle = new Popup({ closeButton: false, closeOnClick: false });
    const bouger = (e: MapLayerMouseEvent) => {
      const insee = e.features?.[0]?.properties?.insee as string | undefined;
      const c = donnees?.communes.find((x) => x.insee === insee);
      if (!c) return;
      setSurvol(c.insee);
      const v = ind.valeur(c);
      bulle.setLngLat(e.lngLat).setHTML(`<strong>${c.nom}</strong><br>${v === null ? "sans valeur" : `${v.toLocaleString("fr-FR")} ${ind.unite}`}`).addTo(carte);
    };
    const sortir = () => { setSurvol(null); bulle.remove(); };
    const cliquer = (e: MapLayerMouseEvent) => {
      const insee = e.features?.[0]?.properties?.insee;
      if (insee) maj({ commune: etat.commune === insee ? null : String(insee) });
    };
    carte.on("mousemove", "sob-fond", bouger);
    carte.on("mouseleave", "sob-fond", sortir);
    carte.on("click", "sob-fond", cliquer);
    return () => { carte.off("mousemove", "sob-fond", bouger); carte.off("mouseleave", "sob-fond", sortir); carte.off("click", "sob-fond", cliquer); bulle.remove(); };
  }, [carte, donnees, ind, etat.commune, maj]);

  const choisie = donnees?.communes.find((c) => c.insee === etat.commune) ?? null;

  return (
    <>
      {cible && createPortal(
        <div className="sobriete">
          <h1>Sobriété foncière</h1>
          <Question question="Combien d'espaces naturels, agricoles et forestiers a-t-on consommé ?" pour="élus, planification" />
          <p className="mention">{MENTION}</p>
          <div className="onglets" role="tablist" aria-label="Vues de la sobriété foncière">
            {([["consommation", "Consommation"], ["trajectoire", "Trajectoire"], ["comparaison", "Habitants"], ["textes", "Textes"]] as const).map(([id, lib]) => (
              <button key={id} type="button" role="tab" aria-selected={onglet === id} className={onglet === id ? "actif" : ""} onClick={() => maj({ onglet: id })}>{lib}</button>
            ))}
          </div>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          {!donnees && !erreur && <p role="status">Chargement…</p>}
          {donnees && (
            <>
              <label className="ligne">Territoire
                <select value={etat.commune ?? ""} onChange={(e) => maj({ commune: e.target.value || null })}>
                  <option value="">Métropole, 49 communes</option>
                  {donnees.communes.map((c) => <option key={c.insee} value={c.insee}>{c.nom}</option>)}
                </select>
              </label>
              {onglet === "consommation" && <VueConsommation d={donnees} choisie={choisie} />}
              {onglet === "trajectoire" && <VueTrajectoire d={donnees} choisie={choisie} />}
              {onglet === "comparaison" && <VueComparaison d={donnees} choisie={choisie} />}
              {onglet === "textes" && <VueTextes />}
              <div className="legende-panneau">
                <strong>{ind.titre}</strong>
                <ul className="legende">
                  {ind.libelles.map((l, i) => <li key={l}><span className="pastille" style={{ background: SEQUENTIEL[i] }} aria-hidden="true" />{l}</li>)}
                  {onglet === "comparaison" && <li><span className="pastille" style={{ background: SANS_VALEUR }} aria-hidden="true" />parc stable ou en baisse</li>}
                </ul>
                {onglet === "trajectoire" && (
                  <Pourquoi source="loi n° 2021-1104 du 22 août 2021, article 191, résumée par l'ANIL" lien="https://www.anil.org/aj-loi-artificialisation-sols-zan/">
                    L'enveloppe est la moitié de la consommation 2011-2021. Après 4 années sur 10, un rythme régulier en a consommé 40 %.
                  </Pourquoi>
                )}
                {(onglet === "consommation" || onglet === "comparaison") && <p className="aide">Classes en quartiles des 49 communes.</p>}
              </div>
              <TableCommunes d={donnees} onglet={onglet} ind={ind} focus={focus} survol={setSurvol} choisir={(insee) => maj({ commune: etat.commune === insee ? null : insee })} />
            </>
          )}
        </div>,
        cible,
      )}
      <PiedCarte ids={["cerema_conso", "insee_rp_serie", "sdes_sitadel", "ign_adminexpress"]} />
    </>
  );
}

function useFlux(insee: string | null) {
  const [f, setF] = useState<Flux[] | null>(null);
  useEffect(() => {
    setF(null);
    let actif = true;
    flux(insee).then((x) => actif && setF(x)).catch(() => actif && setF([]));
    return () => { actif = false; };
  }, [insee]);
  return f;
}

function VueConsommation({ d, choisie }: { d: Communes; choisie: BilanCommune | null }) {
  const f = useFlux(choisie?.insee ?? null);
  const series: SerieGraphe[] = useMemo(() => USAGES.map((u) => ({
    nom: u.libelle, type: "bar", couleur: COULEUR_USAGE[u.id],
    points: (f ?? []).filter((x) => x.usage === u.id).map((x) => [x.annee, x.surface_ha] as [number, number]),
  })), [f]);
  const nom = choisie?.nom ?? "Métropole";
  const total = choisie ? choisie.ref_2011_2021_ha + choisie.conso_2021_2025_ha : d.metropole.ref_2011_2021_ha + d.metropole.conso_2021_2025_ha;
  const parUsage = USAGES.map((u) => ({ ...u, ha: (f ?? []).filter((x) => x.usage === u.id).reduce((s, x) => s + x.surface_ha, 0) }));
  return (
    <>
      <p className="chiffre-cle"><strong>{ha(Math.round(total * 100) / 100)}</strong> d'espaces naturels, agricoles et forestiers consommés de 2011 à 2025, {nom}.</p>
      {f === null ? <p role="status">Chargement…</p> : <Graphe titre={`Consommation annuelle par destination, ${nom}`} unite="ha" series={series} />}
      <table>
        <caption className="masque">Consommation 2011 à 2025 par destination</caption>
        <thead><tr><th>Destination</th><th>2011 à 2025</th><th>Part</th></tr></thead>
        <tbody>
          {parUsage.filter((u) => u.ha !== 0).map((u) => (
            <tr key={u.id}><td><span className="pastille" style={{ background: COULEUR_USAGE[u.id] }} aria-hidden="true" /> {u.libelle}</td><td className="nombre">{ha(Math.round(u.ha * 100) / 100)}</td><td className="nombre">{total ? Math.round((100 * u.ha) / total) : 0} %</td></tr>
          ))}
        </tbody>
      </table>
      <p className="aide">
        Année 2011 : flux du 1er janvier 2011 au 1er janvier 2012. Mesure fiscale des fichiers fonciers : une parcelle
        passe d'une culture NAF à un usage urbanisé. La densification d'un terrain déjà urbanisé n'est pas comptée.
      </p>
    </>
  );
}

function VueTrajectoire({ d, choisie }: { d: Communes; choisie: BilanCommune | null }) {
  const f = useFlux(choisie?.insee ?? null);
  const b = choisie ?? d.metropole;
  const t = useMemo(() => trajectoire(f ?? [], b.enveloppe_ha), [f, b.enveloppe_ha]);
  const series: SerieGraphe[] = useMemo(() => [
    { nom: "Consommation cumulée depuis 2021", type: "line", couleur: "#CC4C02", points: t.map((p) => [p.annee, p.cumul]) },
    { nom: "Rythme régulier jusqu'à l'enveloppe", type: "line", couleur: "#4477AA", pointille: true, points: t.map((p) => [p.annee, p.reguliere]) },
  ], [t]);
  const reste = Math.round((b.enveloppe_ha - b.conso_2021_2025_ha) * 100) / 100;
  const rythme = b.conso_2021_2025_ha / 4;
  return (
    <>
      <p className="chiffre-cle"><strong>{b.part_enveloppe_pct} %</strong> de l'enveloppe indicative consommés au 1er janvier 2025, après 4 années sur 10.</p>
      <dl className="grille">
        <dt>Consommation 2011-2021</dt><dd>{ha(b.ref_2011_2021_ha)}</dd>
        <dt>Enveloppe indicative 2021-2031</dt><dd>{ha(b.enveloppe_ha)}{choisie?.garantie_1ha ? " (garantie d'un hectare)" : ""}</dd>
        <dt>Consommé de 2021 à 2025</dt><dd>{ha(b.conso_2021_2025_ha)}</dd>
        <dt>Reste au 1er janvier 2025</dt><dd>{reste < 0 ? `dépassement de ${ha(-reste)}` : ha(reste)}</dd>
        <dt>Rythme 2021-2025</dt><dd>{ha(Math.round(rythme * 100) / 100)} par an</dd>
        {reste > 0 && rythme > 0 && <><dt>Enveloppe épuisée au rythme actuel</dt><dd>{Math.min(2031, 2025 + Math.floor(reste / rythme))}{2025 + reste / rythme >= 2031 ? " ou après" : ""}</dd></>}
      </dl>
      {f === null ? <p role="status">Chargement…</p> : <Graphe titre={`Trajectoire 2021-2031, ${choisie?.nom ?? "métropole"}`} unite="ha" series={series} />}
      {!choisie && (
        <p className="aide">
          Enveloppe de la métropole : moitié de sa consommation 2011-2021. La somme des enveloppes communales fait {ha(d.metropole.somme_enveloppes_communales_ha)},
          à cause de la garantie d'un hectare. {d.metropole.communes_au_dela} communes ont déjà atteint ou dépassé leur enveloppe indicative.
        </p>
      )}
      <p className="avis">{d.methode}</p>
    </>
  );
}

function VueComparaison({ d, choisie }: { d: Communes; choisie: BilanCommune | null }) {
  const b = choisie ?? d.metropole;
  const dpop = ecart(b.pop_2012, b.pop_2023);
  const dlog = ecart(b.logements_2012, b.logements_2023);
  const dvac = ecart(b.vacants_2012, b.vacants_2023);
  return (
    <>
      <table>
        <caption>Recensements 2012 et 2023, {choisie?.nom ?? "métropole"}</caption>
        <thead><tr><th>Indicateur</th><th>2012</th><th>2023</th><th>Écart</th></tr></thead>
        <tbody>
          <tr><td>Population</td><td className="nombre">{nb(b.pop_2012)}</td><td className="nombre">{nb(b.pop_2023)}</td><td className="nombre">{signe(dpop)}</td></tr>
          <tr><td>Logements</td><td className="nombre">{nb(b.logements_2012)}</td><td className="nombre">{nb(b.logements_2023)}</td><td className="nombre">{signe(dlog)}</td></tr>
          <tr><td>dont vacants</td><td className="nombre">{nb(b.vacants_2012)}</td><td className="nombre">{nb(b.vacants_2023)}</td><td className="nombre">{signe(dvac)}</td></tr>
          <tr><td>Espaces NAF consommés, 2012 à 2023</td><td colSpan={2} /><td className="nombre">{ha(b.conso_2012_2023_ha)}</td></tr>
        </tbody>
      </table>
      {choisie && <p>{choisie.m2_habitat_par_logement === null ? "Le parc de logements n'a pas augmenté : pas de ratio par logement." : `${nb(choisie.m2_habitat_par_logement)} m² d'espaces NAF consommés pour l'habitat par logement supplémentaire.`}</p>}
      <p>{nb(b.logements_autorises_2021_2024)} logements autorisés de 2021 à 2024 (Sitadel), pour {ha(b.conso_2021_2025_ha)} consommés sur la même période.</p>
      <p className="aide">
        Les recensements 2012 et 2023 encadrent les flux du Cerema du 1er janvier 2012 au 1er janvier 2023.
        Un logement peut être construit sans consommer d'espace NAF : par démolition, division ou changement d'usage.
        Le ratio par logement mêle donc des opérations en extension et en renouvellement.
      </p>
    </>
  );
}

function VueTextes() {
  const [t, setT] = useState<Textes | null>(null);
  useEffect(() => { textes().then(setT).catch(() => setT(null)); }, []);
  if (!t) return <p role="status">Chargement…</p>;
  return (
    <>
      <p className="aide">Droit vérifié le {new Date(t.verifie_le).toLocaleDateString("fr-FR")}. Chaque ligne renvoie à la page lue ce jour-là.</p>
      <ul className="alertes">
        {t.textes.map((x) => (
          <li key={x.texte}><strong>{x.texte}</strong> <span className="etiquette">{x.statut}</span><br />{x.contenu} <a href={x.lien} target="_blank" rel="noreferrer">source</a></li>
        ))}
      </ul>
      <p className="avis">{t.methode}</p>
    </>
  );
}

function TableCommunes({ d, onglet, ind, focus, survol, choisir }: { d: Communes; onglet: Onglet; ind: Indicateur; focus: string | null; survol: (i: string | null) => void; choisir: (i: string) => void }) {
  const lignes = [...d.communes].sort((a, b) => (ind.valeur(b) ?? -1) - (ind.valeur(a) ?? -1));
  return (
    <>
      <h3>Communes</h3>
      <div className="defilement">
        <table>
          <thead><tr><th>Commune</th><th>{onglet === "trajectoire" || onglet === "textes" ? "Enveloppe consommée" : ind.unite}</th><th>{onglet === "comparaison" ? "Logements, écart" : "2011 à 2021"}</th></tr></thead>
          <tbody>
            {lignes.map((c) => {
              const v = ind.valeur(c);
              return (
                <tr key={c.insee} className={focus === c.insee ? "survol" : ""} onMouseEnter={() => survol(c.insee)} onMouseLeave={() => survol(null)}>
                  <td><button type="button" className="lien" onClick={() => choisir(c.insee)}>{c.nom}</button></td>
                  <td className="nombre">{v === null ? "" : `${v.toLocaleString("fr-FR")}${ind.unite === "%" ? " %" : ""}`}{(onglet === "trajectoire" || onglet === "textes") && c.part_enveloppe_pct >= 100 ? " (dépassée)" : ""}</td>
                  <td className="nombre">{onglet === "comparaison" ? signe(ecart(c.logements_2012, c.logements_2023)) : ha(c.ref_2011_2021_ha)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
