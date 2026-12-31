import type { FilterSpecification, Map as CarteML, MapLayerMouseEvent } from "maplibre-gl";
import { Popup } from "maplibre-gl";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { MajEtat } from "../App";
import { urlSource, useCarte } from "../carte/Carte";
import { COULEURS_GRAVITE, expressionCouleurGravite } from "../carte/couleurs";
import { Comparateur } from "../composants/Comparateur";
import { PiedCarte } from "../composants/PiedCarte";
import { MENTION, MODE } from "../config";
import { communes, type Commune } from "../donnees/acces";
import {
  GRAVITES, anomalies, bilan, exportCsv, exportGpkg, jeux, journal, migration, regles,
  type Anomalie, type Bilan, type Gravite, type IdJeu, type Jeu, type LigneJournal, type Migration, type Regle,
} from "../donnees/controle";
import type { EtatVue } from "../etat/url";
import { controleVersions, dateCourte, versions as versionsPlui, type ControleVersions, type Version } from "../donnees/memoire";
import { libelleVersion } from "../composants/Frise";
import { Pourquoi, Question } from "../composants/Explication";
const METHODES = "https://github.com/MuhammadSAMBE/UrbaScope/blob/main/docs/methodes.md";

const PAGE = 50;
// Couches des autres espaces masquées ici : la carte ne montre que le contrôle.
const COUCHES_EXPLORATEUR = ["zonage-fond", "zonage-libelle", "psc-surf", "psc-surf-contour", "psc-lin", "psc-pct", "sup-fond", "sup-contour", "parcelle-contour"];
const COUCHES = ["ctl-zonage", "ctl-systematique", "ctl-surf", "ctl-surf-contour", "ctl-ligne", "ctl-point", "ctl-repere", "ctl-survol-surf", "ctl-survol-ligne", "ctl-survol-repere"];
// Martin porte l'identifiant en id de l'objet, les PMTiles en propriété : on lit les deux.
const ID_ANOMALIE = ["coalesce", ["get", "id"], ["id"]];
const SOURCE_COUCHE: Record<string, string> = {
  ZONE_URBA: "zone_urba", PRESCRIPTION_SURF: "prescription_surf", PRESCRIPTION_LIN: "prescription_lin", PRESCRIPTION_PCT: "prescription_pct",
};

function ajouterCouches(carte: CarteML) {
  if (carte.getLayer("ctl-surf")) return;
  const src = (n: string) => ({ source: urlSource(n), "source-layer": n });
  const surface: FilterSpecification = ["==", ["geometry-type"], "Polygon"];
  const ligne: FilterSpecification = ["==", ["geometry-type"], "LineString"];
  const point: FilterSpecification = ["==", ["geometry-type"], "Point"];
  carte.addLayer({ id: "ctl-zonage", type: "line", ...src("zone_urba"), paint: { "line-color": "#8a8f98", "line-width": 0.6 } });
  carte.addLayer({ id: "ctl-systematique", type: "line", ...src("zone_urba"), layout: { visibility: "none" }, paint: { "line-color": "#CC3311", "line-width": 1.5, "line-dasharray": [2, 2] } });
  carte.addLayer({ id: "ctl-surf", type: "fill", ...src("anomalie"), filter: surface, minzoom: 12, paint: { "fill-color": expressionCouleurGravite() as never, "fill-opacity": 0.35 } });
  carte.addLayer({ id: "ctl-surf-contour", type: "line", ...src("anomalie"), filter: surface, minzoom: 12, paint: { "line-color": expressionCouleurGravite() as never, "line-width": 2 } });
  carte.addLayer({ id: "ctl-ligne", type: "line", ...src("anomalie"), filter: ligne, minzoom: 12, paint: { "line-color": expressionCouleurGravite() as never, "line-width": 3 } });
  carte.addLayer({ id: "ctl-point", type: "circle", ...src("anomalie"), filter: point, minzoom: 12, paint: { "circle-color": expressionCouleurGravite() as never, "circle-radius": 5, "circle-stroke-color": "#fff", "circle-stroke-width": 1 } });
  // Repères aux petites échelles : un trou de quelques mètres carrés reste visible.
  carte.addLayer({ id: "ctl-repere", type: "circle", ...src("anomalie_repere"), maxzoom: 14, paint: { "circle-color": expressionCouleurGravite() as never, "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 3, 13, 6], "circle-stroke-color": "#fff", "circle-stroke-width": 1 } });
  carte.addLayer({ id: "ctl-survol-surf", type: "line", ...src("anomalie"), filter: ["==", ID_ANOMALIE, -1] as never, paint: { "line-color": "#FFD400", "line-width": 5 } });
  carte.addLayer({ id: "ctl-survol-ligne", type: "line", ...src("anomalie"), filter: ["==", ID_ANOMALIE, -1] as never, paint: { "line-color": "#FFD400", "line-width": 6, "line-opacity": 0.8 } });
  carte.addLayer({ id: "ctl-survol-repere", type: "circle", ...src("anomalie_repere"), filter: ["==", ID_ANOMALIE, -1] as never, paint: { "circle-radius": 10, "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": "#FFD400", "circle-stroke-width": 4 } });
}

const libelleGravite: Record<Gravite, string> = { bloquant: "Bloquant", majeur: "Majeur", mineur: "Mineur", information: "Information" };
const nombre = (n: number) => n.toLocaleString("fr-FR");

interface Props { etat: EtatVue; maj: MajEtat }

export function Controle({ etat, maj }: Props) {
  const carte = useCarte()!;
  const cible = document.getElementById("panneau-contenu");
  const [listeJeux, setListeJeux] = useState<Jeu[]>([]);
  const [catalogue, setCatalogue] = useState<Regle[]>([]);
  const [donnees, setDonnees] = useState<Bilan | null>(null);
  const [liste, setListe] = useState<{ total: number; anomalies: Anomalie[] } | null>(null);
  const [page, setPage] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [survol, setSurvol] = useState<number | null>(null);
  const [listeCommunes, setListeCommunes] = useState<Commune[]>([]);
  const [comparer, setComparer] = useState(false);
  const filtres = useMemo(() => ({ regle: etat.regle, gravite: etat.gravite as Gravite | null, insee: etat.commune }), [etat.regle, etat.gravite, etat.commune]);

  useEffect(() => {
    jeux().then(setListeJeux).catch(() => setErreur("Résultats du contrôle indisponibles. Lancez make controler."));
    regles().then((r) => setCatalogue(r.regles)).catch(() => undefined);
    communes().then(setListeCommunes).catch(() => undefined);
  }, []);

  useEffect(() => {
    setDonnees(null);
    bilan(etat.jeu).then(setDonnees).catch(() => setErreur("Bilan du contrôle indisponible."));
  }, [etat.jeu]);

  useEffect(() => setPage(0), [etat.jeu, filtres]);
  useEffect(() => {
    setListe(null);
    // Une réponse lente d'un filtre précédent ne doit pas écraser la liste en cours.
    let actif = true;
    anomalies(etat.jeu, filtres, PAGE, page * PAGE).then((l) => actif && setListe(l)).catch(() => actif && setErreur("Liste des anomalies indisponible."));
    return () => { actif = false; };
  }, [etat.jeu, filtres, page]);

  // Couches : ajout une fois, masquage des couches de l'explorateur, retrait au départ de l'espace.
  useEffect(() => {
    ajouterCouches(carte);
    const masquees = COUCHES_EXPLORATEUR.filter((id) => carte.getLayer(id) && carte.getLayoutProperty(id, "visibility") !== "none");
    for (const id of masquees) carte.setLayoutProperty(id, "visibility", "none");
    for (const id of COUCHES) if (id !== "ctl-systematique") carte.setLayoutProperty(id, "visibility", "visible");
    return () => {
      for (const id of COUCHES) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", "none");
      for (const id of masquees) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", "visible");
    };
  }, [carte]);

  const regleChoisie = donnees?.bilan.filter((b) => b.regle === etat.regle) ?? [];
  const systematique = regleChoisie.find((b) => b.systematique);

  // Filtres de la carte : mêmes critères que la liste.
  useEffect(() => {
    const f: unknown[] = ["all", ["==", ["get", "jeu"], etat.jeu]];
    if (etat.regle) f.push(["==", ["get", "regle"], etat.regle]);
    if (etat.gravite) f.push(["==", ["get", "gravite"], etat.gravite]);
    if (etat.commune) f.push(["==", ["get", "insee"], etat.commune]);
    for (const [id, geom] of [["ctl-surf", "Polygon"], ["ctl-surf-contour", "Polygon"], ["ctl-ligne", "LineString"], ["ctl-point", "Point"]]) {
      carte.setFilter(id, ["all", f, ["==", ["geometry-type"], geom]] as never);
    }
    carte.setFilter("ctl-repere", f as never);
    // Règle systématique : la carte souligne toute la couche concernée au lieu de recopier ses objets.
    const nomSource = systematique ? SOURCE_COUCHE[systematique.couche] : undefined;
    if (nomSource && carte.getLayer("ctl-systematique")) {
      carte.removeLayer("ctl-systematique");
      carte.addLayer({ id: "ctl-systematique", type: "line", source: urlSource(nomSource), "source-layer": nomSource, paint: { "line-color": "#CC3311", "line-width": 1.5, "line-dasharray": [2, 2] } }, "ctl-surf");
    } else if (carte.getLayer("ctl-systematique")) {
      carte.setLayoutProperty("ctl-systematique", "visibility", "none");
    }
  }, [carte, etat.jeu, etat.regle, etat.gravite, etat.commune, systematique]);

  useEffect(() => {
    const filtre = ["==", ID_ANOMALIE, survol ?? -1] as never;
    for (const id of ["ctl-survol-surf", "ctl-survol-ligne", "ctl-survol-repere"]) carte.setFilter(id, filtre);
  }, [carte, survol]);

  // Survol de la carte : infobulle et ligne correspondante dans la liste.
  useEffect(() => {
    const bulle = new Popup({ closeButton: false, closeOnClick: false, maxWidth: "280px" });
    const couches = ["ctl-surf", "ctl-ligne", "ctl-point", "ctl-repere"];
    const bouger = (e: MapLayerMouseEvent) => {
      const f = e.features?.[0];
      if (!f) return;
      carte.getCanvas().style.cursor = "pointer";
      setSurvol(Number(f.properties?.id ?? f.id));
      const p = f.properties as Record<string, string>;
      bulle.setLngLat(e.lngLat).setHTML(`<strong>${p.regle}</strong> ${libelleGravite[p.gravite as Gravite] ?? ""}<br>${p.couche}${p.gid ? " " + p.gid : ""}`).addTo(carte);
    };
    const sortir = () => {
      carte.getCanvas().style.cursor = "";
      setSurvol(null);
      bulle.remove();
    };
    for (const c of couches) {
      carte.on("mousemove", c, bouger);
      carte.on("mouseleave", c, sortir);
    }
    return () => {
      for (const c of couches) {
        carte.off("mousemove", c, bouger);
        carte.off("mouseleave", c, sortir);
      }
      bulle.remove();
    };
  }, [carte]);

  const telechargerCsv = async () => {
    const { url, nom } = await exportCsv(etat.jeu, filtres);
    const a = document.createElement("a");
    a.href = url;
    a.download = nom;
    a.click();
  };
  const gpkg = exportGpkg(etat.jeu, filtres);

  const parGravite = (g: Gravite) => donnees?.bilan.filter((b) => b.gravite === g).reduce((s, b) => s + b.nb, 0) ?? 0;
  const reglesBilan = useMemo(() => {
    const m = new Map<string, { regle: string; gravite: Gravite; libelle: string; page: number; origine: string; nb: number; couches: string[]; systematique: boolean }>();
    for (const b of donnees?.bilan ?? []) {
      const r = m.get(b.regle) ?? { regle: b.regle, gravite: b.gravite, libelle: b.libelle, page: b.page, origine: b.origine, nb: 0, couches: [], systematique: false };
      r.nb += b.nb;
      r.couches.push(b.couche);
      r.systematique ||= b.systematique;
      m.set(b.regle, r);
    }
    return [...m.values()];
  }, [donnees]);
  const lien = (page: number) => `${donnees?.standard.url ?? ""}#page=${page}`;
  const jeuCourant = listeJeux.find((j) => j.jeu === etat.jeu);

  const onglets = (
    <div className="onglets" role="tablist" aria-label="Vues du contrôle">
      {[["anomalies", "Anomalies"], ["versions", "14 versions"], ["migration", "Migration v2024"], ["methode", "Méthode"]].map(([id, lib]) => (
        <button key={id} type="button" role="tab" aria-selected={etat.onglet === id} className={etat.onglet === id ? "actif" : ""} onClick={() => maj({ onglet: id })}>{lib}</button>
      ))}
    </div>
  );

  const vueAnomalies = (
    <>
      <label className="ligne">
        Jeu contrôlé
        <select value={etat.jeu} onChange={(e) => maj({ jeu: e.target.value as IdJeu, regle: null })}>
          <option value="plui">PLUi chargé</option>
          <option value="migration">PLUi migré en v2024</option>
          <option value="test_erreurs">Jeu de test (fictif)</option>
        </select>
      </label>
      {jeuCourant && <p className="aide">{jeuCourant.libelle}. Contrôlé le {new Date(jeuCourant.controle).toLocaleDateString("fr-FR")}.</p>}
      {etat.jeu === "test_erreurs" && <p className="avis">Données fictives construites pour tester les règles : une erreur volontaire par règle, à Vaulnaveys-le-Haut.</p>}
      {donnees && (
        <p className="aide">
          Référence : <a href={donnees.standard.url} target="_blank" rel="noreferrer">{donnees.standard.nom}</a> du {new Date(donnees.standard.date).toLocaleDateString("fr-FR")}.
        </p>
      )}

      <div className="compteurs" role="group" aria-label="Anomalies par gravité">
        {GRAVITES.map((g) => (
          <button key={g} type="button" aria-pressed={etat.gravite === g} onClick={() => maj({ gravite: etat.gravite === g ? null : g })}>
            <span className="pastille" style={{ background: COULEURS_GRAVITE[g] }} aria-hidden="true" />
            {libelleGravite[g]} <strong>{nombre(parGravite(g))}</strong>
          </button>
        ))}
      </div>

      <fieldset>
        <legend>Filtres</legend>
        <label className="ligne">
          Règle
          <select value={etat.regle ?? ""} onChange={(e) => maj({ regle: e.target.value || null })}>
            <option value="">Toutes les règles</option>
            {reglesBilan.map((r) => <option key={r.regle} value={r.regle}>{r.regle} : {r.libelle}</option>)}
          </select>
        </label>
        <label className="ligne">
          Commune
          <select value={etat.commune ?? ""} onChange={(e) => maj({ commune: e.target.value || null })}>
            <option value="">Les 49 communes</option>
            {listeCommunes.map((c) => {
              const n = donnees?.communes.find((x) => x.insee === c.insee)?.nb ?? 0;
              return <option key={c.insee} value={c.insee}>{c.nom} ({n})</option>;
            })}
          </select>
        </label>
        <p className="aide">Le filtre par commune ne garde que les anomalies localisées.</p>
      </fieldset>
      <Pourquoi source="méthodes d'UrbaScope, seuils et tolérances" lien={METHODES}>
        Recouvrements et trous comptent au-delà de 1 m² : les arrondis de coordonnées créent des écarts de quelques centimètres carrés.
        Une règle en écart sur tous les objets d'une couche est signalée une fois, sans recopier la couche.
      </Pourquoi>

      <h3>Règles en écart</h3>
      {!donnees && !erreur && <p role="status">Chargement…</p>}
      {donnees && reglesBilan.length === 0 && <p>Aucune anomalie : le jeu respecte toutes les règles contrôlées.</p>}
      {reglesBilan.length > 0 && (
        <table className="tableau-regles">
          <thead><tr><th>Règle</th><th>Écart</th><th>Nombre</th></tr></thead>
          <tbody>
            {reglesBilan.map((r) => (
              <tr key={r.regle} className={etat.regle === r.regle ? "choisie" : ""}>
                <td>
                  <button type="button" className="lien" onClick={() => maj({ regle: etat.regle === r.regle ? null : r.regle })} aria-pressed={etat.regle === r.regle}>
                    <span className="pastille" style={{ background: COULEURS_GRAVITE[r.gravite] }} aria-hidden="true" /> {r.regle}
                  </button>
                </td>
                <td>
                  {r.libelle}{" "}
                  <a href={lien(r.page)} target="_blank" rel="noreferrer" title="Page du standard">p. {r.page}</a>
                  {r.origine === "interprétation" && <span className="etiquette" title="Lecture du standard propre à UrbaScope">interprétation</span>}
                  {r.systematique && <span className="etiquette">toute la couche</span>}
                </td>
                <td className="nombre">{nombre(r.nb)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {systematique && (
        <p className="avis">
          La règle {systematique.regle} touche les {nombre(systematique.nb_objets ?? 0)} objets de {systematique.couche}. La carte souligne la couche entière en tirets.
        </p>
      )}
      {regleChoisie[0] && <ExplicationRegle code={regleChoisie[0].regle} catalogue={catalogue} lien={lien} />}

      <h3>Anomalies {liste && `(${nombre(liste.total)})`}</h3>
      {!liste && <p role="status">Chargement…</p>}
      {liste && liste.total === 0 && <p>Aucune anomalie pour ces filtres.</p>}
      {liste && liste.anomalies.length > 0 && (
        <>
          <ul className="liste-anomalies">
            {liste.anomalies.map((a) => (
              <li key={a.id} className={survol === a.id ? "survol" : ""} onMouseEnter={() => setSurvol(a.id)} onMouseLeave={() => setSurvol(null)}>
                <button
                  type="button"
                  className="lien"
                  disabled={!a.bbox}
                  onFocus={() => setSurvol(a.id)}
                  onClick={() => a.bbox && carte.fitBounds(a.bbox, { padding: 80, maxZoom: 18, duration: 600 })}
                  title={a.bbox ? "Centrer la carte sur l'anomalie" : "Anomalie sans géométrie"}
                >
                  <span className="pastille" style={{ background: COULEURS_GRAVITE[a.gravite] }} aria-hidden="true" /> {a.regle}
                </button>{" "}
                {a.message}
                <span className="aide"> {a.couche}{a.gid ? ` ${a.gid}` : ""}{a.commune ? `, ${a.commune}` : ""}</span>
              </li>
            ))}
          </ul>
          <div className="actions">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Page précédente</button>
            <span className="aide">Page {page + 1} sur {Math.max(1, Math.ceil(liste.total / PAGE))}</span>
            <button type="button" disabled={(page + 1) * PAGE >= liste.total} onClick={() => setPage(page + 1)}>Page suivante</button>
          </div>
        </>
      )}

      <h3>Exporter</h3>
      <div className="actions">
        <button type="button" onClick={telechargerCsv}>CSV des anomalies filtrées</button>
        <a className="bouton" href={gpkg.url} download>GeoPackage{gpkg.filtre ? " filtré" : " complet (zip)"}</a>
      </div>
      {!gpkg.filtre && <p className="aide">Démo : le GeoPackage contient tout le jeu, sans filtre. Le mode complet applique les filtres.</p>}
    </>
  );

  return (
    <>
      {cible && createPortal(
        <div className="controle">
          <h1>Contrôle CNIG</h1>
          <Question question="Le PLUi publié est-il conforme au standard CNIG ?" pour="service SIG, bureau d'études" />
          <p className="mention">{MENTION}</p>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          {onglets}
          {etat.onglet === "migration" ? <VueMigration onComparer={() => setComparer(true)} /> : etat.onglet === "methode" ? <VueMethode />
            : etat.onglet === "versions" ? <VueVersions lien={lien} /> : vueAnomalies}
        </div>,
        cible,
      )}
      <Legende />
      {comparer && <Comparateur onFermer={() => setComparer(false)} centre={carte.getCenter().toArray() as [number, number]} zoom={carte.getZoom()} />}
      <PiedCarte ids={["gpu_plui", "etalab_cadastre", "ign_adminexpress"]} />
    </>
  );
}

function ExplicationRegle({ code, catalogue, lien }: { code: string; catalogue: Regle[]; lien: (p: number) => string }) {
  const r = catalogue.find((x) => x.code === code);
  if (!r) return null;
  return (
    <div className="explication">
      <p><strong>{r.code}</strong> : {r.libelle}.</p>
      <p>Fondement : {r.reference}, <a href={lien(r.page)} target="_blank" rel="noreferrer">page {r.page}</a>. Gravité : {libelleGravite[r.gravite]}.</p>
      {r.explication && <p>{r.explication}</p>}
      {r.origine === "interprétation" && <p className="aide">Cette règle traduit une lecture du standard par UrbaScope. Elle peut être discutée.</p>}
    </div>
  );
}

function Legende() {
  return (
    <div className="legende-carte" aria-label="Légende des anomalies">
      <strong>Gravité</strong>
      <ul className="legende">
        {GRAVITES.map((g) => <li key={g}><span className="pastille" style={{ background: COULEURS_GRAVITE[g] }} aria-hidden="true" />{libelleGravite[g]}</li>)}
      </ul>
      <span className="aide">Repères ronds sous le zoom 14, objets au-delà du zoom 12.</span>
    </div>
  );
}

const libelleTraitement: Record<string, string> = { automatique: "Automatique", supprimé: "Supprimé", ambigu: "Ambigu, à arbitrer", "à compléter": "À compléter" };

function VueMigration({ onComparer }: { onComparer: () => void }) {
  const [m, setM] = useState<Migration | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [regle, setRegle] = useState<string | null>(null);
  const [lignes, setLignes] = useState<{ total: number; journal: LigneJournal[] } | null>(null);
  useEffect(() => { migration().then(setM).catch(() => setErreur("Rapport de migration indisponible.")); }, []);
  useEffect(() => {
    setLignes(null);
    if (regle) journal(regle).then(setLignes).catch(() => setErreur("Journal indisponible."));
  }, [regle]);
  if (erreur) return <p className="erreur" role="alert">{erreur}</p>;
  if (!m) return <p role="status">Chargement…</p>;
  const nb = (code: string) => m.bilan.find((b) => b.regle === code)?.nb ?? 0;
  const max = Math.max(1, ...m.comparaison.map((c) => Math.max(c.avant, c.apres)));
  const totalAvant = m.comparaison.reduce((s, c) => s + c.avant, 0);
  const totalApres = m.comparaison.reduce((s, c) => s + c.apres, 0);
  return (
    <>
      <p>
        Cible : <a href={m.standard_cible.url} target="_blank" rel="noreferrer">{m.standard_cible.nom}</a>. Le document source n'est pas modifié : la migration écrit une copie.
      </p>
      <p className="aide">Une transformation sûre est appliquée. Un cas ambigu est conservé et signalé, avec une proposition. Un attribut sans source reste vide.</p>
      <div className="actions"><button type="button" onClick={onComparer}>Comparer avant et après sur la carte</button></div>

      <h3>Contrôle avant et après</h3>
      <p>{nombre(totalAvant)} anomalies avant, {nombre(totalApres)} après.</p>
      <table>
        <thead><tr><th>Règle</th><th>Avant</th><th>Après</th></tr></thead>
        <tbody>
          {m.comparaison.map((c) => (
            <tr key={c.regle}>
              <td title={c.libelle}><span className="pastille" style={{ background: COULEURS_GRAVITE[c.gravite] }} aria-hidden="true" /> {c.regle}</td>
              <td className="nombre"><span className="barre" style={{ width: `${(60 * c.avant) / max}px` }} aria-hidden="true" />{nombre(c.avant)}</td>
              <td className="nombre"><span className="barre" style={{ width: `${(60 * c.apres) / max}px` }} aria-hidden="true" />{nombre(c.apres)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Table de correspondance</h3>
      <table>
        <thead><tr><th>Code</th><th>Source vers cible</th><th>Traitement</th><th>Objets</th></tr></thead>
        <tbody>
          {m.regles.map((r) => (
            <tr key={r.code} className={regle === r.code ? "choisie" : ""}>
              <td><button type="button" className="lien" onClick={() => setRegle(regle === r.code ? null : r.code)} aria-pressed={regle === r.code}>{r.code}</button></td>
              <td>{r.objet} : {r.source} vers {r.cible}. <span className="aide">{r.explication} Page {r.page}.</span></td>
              <td><span className={`traitement t-${r.traitement.replace(/[^a-z]/g, "")}`}>{libelleTraitement[r.traitement]}</span></td>
              <td className="nombre">{nombre(nb(r.code))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {regle && (
        <>
          <h3>Journal {regle} {lignes && `(${nombre(lignes.total)} lignes, 50 premières)`}</h3>
          {!lignes && <p role="status">Chargement…</p>}
          {lignes && lignes.total === 0 && <p>Aucun objet concerné.</p>}
          {lignes && lignes.journal.length > 0 && (
            <table>
              <thead><tr><th>Objet</th><th>Avant</th><th>Après</th><th>Proposition</th></tr></thead>
              <tbody>
                {lignes.journal.map((l) => (
                  <tr key={l.id}><td>{l.couche} {l.gid ?? ""}</td><td>{l.avant ?? "vide"}</td><td>{l.apres ?? "vide"}</td><td>{l.proposition ?? ""}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </>
  );
}

function VueMethode() {
  return (
    <div className="methode">
      <h3>Ce qui est contrôlé</h3>
      <p>Le contrôle porte sur les données du PLUi diffusées par le flux WFS du Géoportail de l'urbanisme. Il couvre la structure, les types, les listes de codes, les dates, le nommage des pièces, la topologie du zonage et les liens.</p>
      <p>Chaque règle cite la page du standard qui la fonde. Une règle marquée « interprétation » traduit une lecture propre à UrbaScope.</p>
      <h3>Tolérances</h3>
      <p>Un recouvrement ou un trou compte au-delà de 1 m². Les écarts avec la limite communale comptent au-delà de 1 m² et de 2 m de large.</p>
      <p>La limite de référence est celle du cadastre, car le PLUi est saisi sur le plan cadastral. Les vides du cadastre entre communes, le long des cours d'eau, sont comblés avant la comparaison.</p>
      <h3>Comparaison avec le validateur du GPU</h3>
      <p>Le validateur officiel est l'outil libre ignf/validator (licence CeCILL-B). Il contrôle le dossier déposé : arborescence, fichiers, colonnes et types, selon un modèle par version du standard.</p>
      <p>UrbaScope ne lit pas le dossier déposé. Il lit le flux WFS, où un attribut absent du fichier et un attribut vide se confondent. La règle S01 garde donc les deux lectures.</p>
      <p>UrbaScope ajoute la comparaison à la limite cadastrale, l'accès effectif aux liens, le sens des noms de fichiers et le changement de sens du code 18-05. Leur présence dans le validateur reste à vérifier sur son modèle 2024.</p>
      <p className="avis">La comparaison chiffrée avec le validateur reste à faire. Au 23/12/2026, le site du GPU était en maintenance : ni l'archive déposée ni le modèle cnig_PLUi_2024 du validateur n'ont pu être téléchargés.</p>
      <h3>Limites</h3>
      <p>Le code 56-00, annoncé dans l'historique de la révision 2025, ne figure ni dans les tables de codes du standard ni dans le registre du CNIG. Il n'est pas chargé.</p>
      <p>Les informations (INFO_SURF, INFO_LIN, INFO_PCT) sont vides dans le flux du PLUi. Leurs règles sont vérifiées sur le jeu de test.</p>
      {MODE === "demo" && <p className="aide">Démo : les résultats sont ceux du dernier contrôle lancé en mode complet.</p>}
    </div>
  );
}

// Contrôle des 14 versions déposées depuis 2020 : mêmes règles pour toutes, anomalies apparues, corrigées et restantes.
function VueVersions({ lien }: { lien: (p: number) => string }) {
  const [c, setC] = useState<ControleVersions | null>(null);
  const [liste, setListe] = useState<Version[]>([]);
  const [choisie, setChoisie] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([controleVersions(), versionsPlui()]).then(([a, b]) => { setC(a); setListe(b); })
      .catch(() => setErreur("Contrôle des versions indisponible."));
  }, []);
  if (erreur) return <p className="erreur" role="alert">{erreur}</p>;
  if (!c) return <p role="status">Chargement…</p>;
  const somme = (v: string, k: "restantes" | "apparues" | "corrigees") => c.lignes.filter((l) => l.version === v).reduce((s, l) => s + l[k], 0);
  const max = Math.max(1, ...liste.map((v) => somme(v.version, "restantes")));
  const detail = c.lignes.filter((l) => l.version === choisie && (l.restantes || l.apparues || l.corrigees));
  const gardees = c.regles.filter((r) => r.gardee);
  const ecartees = c.regles.filter((r) => !r.gardee);
  return (
    <>
      <p>Les 14 versions sont contrôlées avec les mêmes {gardees.length} règles : celles qui valent pour toutes.</p>
      <table className="tableau-memoire">
        <thead><tr><th>Version</th><th>Restantes</th><th>Apparues</th><th>Corrigées</th></tr></thead>
        <tbody>
          {liste.map((v) => (
            <tr key={v.version} className={choisie === v.version ? "choisie" : ""}>
              <td>
                <button type="button" className="lien" aria-pressed={choisie === v.version} title={libelleVersion(v)}
                  onClick={() => setChoisie(choisie === v.version ? null : v.version)}>{dateCourte(v.version)}</button>
              </td>
              <td className="nombre"><span className="barre" style={{ width: `${(50 * somme(v.version, "restantes")) / max}px` }} aria-hidden="true" />{nombre(somme(v.version, "restantes"))}</td>
              <td className="nombre">{nombre(somme(v.version, "apparues"))}</td>
              <td className="nombre">{nombre(somme(v.version, "corrigees"))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="aide">Les archives du 28/05/2020, du 02/07/2021 et du 22/04/2022 n'ont pas de prescriptions : leurs anomalies apparaissent au 16/12/2022.</p>
      {choisie && (
        <>
          <h3>Version du {dateCourte(choisie)}, par règle</h3>
          {detail.length === 0 ? <p>Aucune anomalie sur les règles communes, ni apparue, ni corrigée.</p> : (
            <table className="tableau-memoire">
              <thead><tr><th>Règle</th><th>Restantes</th><th>Apparues</th><th>Corrigées</th></tr></thead>
              <tbody>
                {detail.map((l) => (
                  <tr key={l.regle}>
                    <td title={l.libelle}>
                      <span className="pastille" style={{ background: COULEURS_GRAVITE[l.gravite as Gravite] }} aria-hidden="true" /> {l.regle}{" "}
                      <span className="aide">{l.libelle}{l.page ? <>, <a href={lien(l.page)} target="_blank" rel="noreferrer">p. {l.page}</a></> : null}</span>
                      {l.exemple && l.restantes > 0 && <><br /><span className="aide">Exemple : {l.exemple}</span></>}
                    </td>
                    <td className="nombre">{nombre(l.restantes)}</td><td className="nombre">{nombre(l.apparues)}</td><td className="nombre">{nombre(l.corrigees)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      <details>
        <summary>{ecartees.length} règles écartées de la comparaison</summary>
        <ul className="liste-simple">
          {ecartees.map((r) => <li key={r.code}><strong>{r.code}</strong> : {r.raison}.</li>)}
        </ul>
      </details>
      <Pourquoi source="archives CNIG du Géoportail de l'urbanisme ; suivi du document, standard CNIG PLU v2024 rev. 2025-06, page 4">
        {c.methode}
      </Pourquoi>
    </>
  );
}
