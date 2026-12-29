import type { Map as CarteML, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { MajEtat } from "../App";
import { urlSource, useCarte } from "../carte/Carte";
import { LIBELLES_TYPEZONE, expressionCouleurZone } from "../carte/couleurs";
import { PiedCarte } from "../composants/PiedCarte";
import { Recherche } from "../composants/Recherche";
import { MODE } from "../config";
import {
  LIBELLES_NIVEAU, PROJETS, URL_CNIG, changementsDeRegle, communesDemo, evaluer, faitsDroit, libelleLisible, lienPage, pointsDecisifs,
  regrouperPrescriptions, resteAVerifier, type Effet, type FaitsDroit, type Projet, type Raison,
} from "../donnees/droit";
import type { EtatVue } from "../etat/url";
import { exporterDroitPdf } from "../export/pdfDroit";
import { BlocAutorisations } from "./DroitAutorisations";
import { BlocEvolution } from "./DroitEvolution";
import { BlocPreemption } from "./DroitPreemption";
import { BlocRisques } from "./DroitRisques";
import { BlocServitudes } from "./DroitServitudes";
import { Pourquoi, Question } from "../composants/Explication";
const METHODES = "https://github.com/MuhammadSAMBE/UrbaScope/blob/main/docs/methodes.md";

const ZOOM_PARCELLES = 15;
const COUCHES_AUTRES = ["zonage-fond", "zonage-contour", "zonage-libelle", "psc-surf", "psc-surf-contour", "psc-lin", "psc-pct",
  "sup-fond", "sup-contour", "parcelle-contour", "parcelle-clic", "parcelle-selection", "ads-parcelle", "ads-parcelle-choisie"];
const EFFETS: { id: Effet; libelle: string }[] = [
  { id: "interdit", libelle: "Interdit" }, { id: "limite", libelle: "Limite" }, { id: "oblige", libelle: "Oblige" },
  { id: "protège", libelle: "Protège" }, { id: "informe", libelle: "Informe" },
];
const pct = (p: number | null) => (p == null ? "" : `${(p * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`);
const dateCnig = (d?: string | null) => (d && /^\d{8}$/.test(d) ? `${d.slice(6)}/${d.slice(4, 6)}/${d.slice(0, 4)}` : "date inconnue");
const dateFr = (d?: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "date inconnue");
const mesure = (x: { part: number | null; longueur_m: number | null }) =>
  x.part != null ? `${pct(x.part)} de la parcelle` : x.longueur_m != null ? `${x.longueur_m} m de linéaire` : "objet ponctuel";
const dateV = (v: string) => `${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}`;

function ListeRaisons({ raisons }: { raisons: Raison[] }) {
  return (
    <ul className="raisons">
      {raisons.map((r, i) => (
        <li key={i} className={`raison-${r.niveau}`}>
          <span className="etiquette">{LIBELLES_NIVEAU[r.niveau]}</span> {r.texte}
          {r.lien && <> <a href={r.lien} target="_blank" rel="noopener noreferrer">texte</a></>}
        </li>
      ))}
    </ul>
  );
}

function ajouterCouches(carte: CarteML) {
  if (carte.getLayer("dr-zonage")) return;
  const src = (n: string) => ({ source: urlSource(n), "source-layer": n });
  carte.addLayer({ id: "dr-zonage", type: "fill", ...src("zone_urba"), paint: { "fill-color": expressionCouleurZone("cnig") as never, "fill-opacity": 0.3 } });
  carte.addLayer({ id: "dr-zonage-contour", type: "line", ...src("zone_urba"), paint: { "line-color": "rgb(99,99,99)", "line-width": 0.8 } });
  carte.addLayer({ id: "dr-psc", type: "line", ...src("prescription_surf"), minzoom: 14, paint: { "line-color": "#AA3377", "line-width": 1.2, "line-dasharray": [2, 1] } });
  carte.addLayer({ id: "dr-parcelle", type: "fill", ...src("parcelle"), minzoom: ZOOM_PARCELLES, paint: { "fill-color": "#000", "fill-opacity": 0.01, "fill-outline-color": "#444" } });
  carte.addLayer({ id: "dr-choisie", type: "line", ...src("parcelle"), filter: ["==", ["get", "idu"], ""], paint: { "line-color": "#FFD400", "line-width": 4 } });
  carte.addLayer({
    id: "dr-zonage-libelle", type: "symbol", ...src("zone_urba"), minzoom: 15,
    layout: { "text-field": ["get", "libelle"], "text-font": ["Source Sans Pro Regular"], "text-size": 12 },
    paint: { "text-color": "#111", "text-halo-color": "#fff", "text-halo-width": 1.5 },
  });
}
const MES_COUCHES = ["dr-zonage", "dr-zonage-contour", "dr-psc", "dr-parcelle", "dr-choisie", "dr-zonage-libelle"];

interface Props { etat: EtatVue; maj: MajEtat }

export function Droit({ etat, maj }: Props) {
  const carte = useCarte()!;
  const cible = document.getElementById("panneau-contenu");
  const [faits, setFaits] = useState<FaitsDroit | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);
  const projet = etat.projet as Projet;
  const [demo, setDemo] = useState<string | null>(null);

  useEffect(() => {
    if (MODE !== "demo") return;
    communesDemo().then((c) => {
      const v = Object.values(c);
      const n = (p: string) => v.filter((x) => x.perimetre === p);
      const modifiees = n("parcelles_modifiees");
      setDemo(`Démo : toutes les parcelles des ${n("commune").length} communes pilotes (Grenoble, Meylan, Vaulnaveys-le-Haut)`
        + (modifiees.length ? `, et les ${modifiees.reduce((s, x) => s + x.parcelles, 0)} parcelles dont la règle a changé dans ${modifiees.length} autres communes.` : "."));
    }).catch(() => setDemo(null));
  }, []);

  useEffect(() => {
    ajouterCouches(carte);
    for (const id of COUCHES_AUTRES) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", "none");
    for (const id of MES_COUCHES) carte.setLayoutProperty(id, "visibility", "visible");
    return () => { for (const id of MES_COUCHES) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", "none"); };
  }, [carte]);

  useEffect(() => {
    if (carte.getLayer("dr-choisie")) carte.setFilter("dr-choisie", ["==", ["get", "idu"], etat.idu ?? ""]);
    if (!etat.idu) { setFaits(null); return; }
    let actif = true;
    setFaits(null);
    setErreur(null);
    faitsDroit(etat.idu).then((f) => {
      if (!actif) return;
      setFaits(f);
      const [x0, y0, x1, y1] = f.parcelle.bbox;
      if (carte.getZoom() < ZOOM_PARCELLES || !carte.getBounds().contains([(x0 + x1) / 2, (y0 + y1) / 2]))
        carte.fitBounds(f.parcelle.bbox, { padding: 80, maxZoom: 18, duration: 600 });
    }).catch((e: Error) => actif && setErreur(e.message));
    return () => { actif = false; };
  }, [carte, etat.idu]);

  useEffect(() => {
    const cliquer = (e: MapLayerMouseEvent) => {
      const idu = e.features?.[0]?.properties?.idu;
      if (idu) { maj({ idu: String(idu) }); setMessage(null); }
    };
    const loin = (e: MapLayerMouseEvent) => {
      if (carte.getZoom() < ZOOM_PARCELLES) setMessage(`Zoom insuffisant : approchez-vous (niveau ${ZOOM_PARCELLES}) pour choisir une parcelle.`);
      void e;
    };
    carte.on("click", "dr-parcelle", cliquer);
    carte.on("click", loin);
    return () => { carte.off("click", "dr-parcelle", cliquer); carte.off("click", loin); };
  }, [carte, maj]);

  const avis = useMemo(() => (faits ? evaluer(faits, projet) : null), [faits, projet]);
  const verifier = useMemo(() => (faits && avis ? resteAVerifier(faits, avis) : []), [faits, avis]);

  const panneau = (
    <div className="droit">
      <h1>Fiche parcelle</h1>
      <Question question="Que peut-on faire sur cette parcelle, qu'est-ce qui l'empêche, qu'est-ce qui a changé ?" pour="porteur de projet, acquéreur, instructeur" />
      <Recherche onChoix={(r) => {
        carte.fitBounds(r.bbox, { padding: 40, maxZoom: r.type === "commune" ? 14 : 18, duration: 600 });
        if (r.type === "parcelle") maj({ idu: r.code });
      }} />
      <fieldset className="projets">
        <legend>Projet</legend>
        {PROJETS.map((p) => (
          <label key={p.id} className="case">
            <input type="radio" name="projet" value={p.id} checked={projet === p.id} onChange={() => maj({ projet: p.id })} />
            {p.libelle}
          </label>
        ))}
      </fieldset>
      {message && <p className="avis" role="status">{message}</p>}
      {MODE === "demo" && demo && <p className="aide">{demo}</p>}
      {!etat.idu && <p className="aide">Cliquez sur une parcelle (zoom 15) ou cherchez une adresse.</p>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {etat.idu && !faits && !erreur && <p role="status" aria-busy="true">Chargement de la fiche…</p>}
      {faits && avis && (
        <section className="fiche" aria-labelledby="titre-droit">
          <h2 id="titre-droit">Parcelle {faits.parcelle.section} {faits.parcelle.numero}, {faits.parcelle.commune}</h2>
          <div className={`verdict verdict-${avis.niveau}`} role="status">
            <span className="verdict-niveau">{LIBELLES_NIVEAU[avis.niveau]}</span>
            <span>{PROJETS.find((p) => p.id === projet)?.libelle}, au vu des données publiées.</span>
          </div>
          <h3>Points décisifs</h3>
          <ListeRaisons raisons={pointsDecisifs(avis)} />
          <Pourquoi source="méthodes d'UrbaScope, mesure sur les 49 communes" lien={METHODES}>
            L'avis prend la raison la plus grave. Une règle sous 5 % de la parcelle ne décide pas seule :
            sous ce seuil, la bande de zone mesure 0,11 m de large en médiane, un écart de calage avec le cadastre.
          </Pourquoi>
          {changementsDeRegle(faits.evolution).length > 0 && faits.evolution && (
            <p className="note-evolution">
              Règle modifiée entre le PLUi du {dateV(faits.evolution.versions.avant)} et celui du {dateV(faits.evolution.versions.apres)} :{" "}
              {changementsDeRegle(faits.evolution).length} changement{changementsDeRegle(faits.evolution).length > 1 ? "s" : ""}, détail au bloc F.
            </p>
          )}
          <h3>Ce qu'il reste à vérifier</h3>
          {verifier.length ? <ul className="a-verifier">{verifier.map((v) => <li key={v}>{v}</li>)}</ul>
            : <p>Rien d'autre que le règlement de la zone, à lire avant de déposer.</p>}
          <p className="mention" role="note">{faits.mention}</p>

          {avis.raisons.length > 3 && (
            <details>
              <summary>Toutes les raisons ({avis.raisons.length})</summary>
              <ListeRaisons raisons={avis.raisons} />
            </details>
          )}
          <details>
            <summary>A. Règles du PLUi</summary>
            <p className="aide">
              {faits.regles.document ? `PLUi ${faits.regles.document.idurba}, approuvé le ${dateCnig(faits.regles.document.datappro)}, procédure ${faits.regles.document.nomproc ?? "?"}.` : "Document non trouvé."}
            </p>
            <table>
              <caption>Zones</caption>
              <thead><tr><th scope="col">Zone</th><th scope="col">Part</th><th scope="col">Règlement</th></tr></thead>
              <tbody>
                {faits.regles.zones.map((z) => (
                  <tr key={z.libelle + z.part}>
                    <td><strong>{z.libelle}</strong> {LIBELLES_TYPEZONE[z.typezone] ?? z.typezone}{z.libelong ? ` : ${z.libelong}` : ""}</td>
                    <td>{pct(z.part)}</td>
                    <td>{z.urlfic ? <a href={z.urlfic} target="_blank" rel="noopener noreferrer">règlement de zone</a> : "non fourni"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {EFFETS.map((e) => {
              const liste = regrouperPrescriptions(faits.regles.prescriptions.filter((x) => x.effet === e.id));
              if (!liste.length) return null;
              return (
                <div key={e.id} className="effet">
                  <h4><span className={`pastille effet-${e.id}`} aria-hidden="true" />{e.libelle} ({liste.length})</h4>
                  <ul>
                    {liste.map(({ objet: x, nombre, objets }) => (
                      <li key={x.geom_type + x.gid}>
                        <strong>{libelleLisible(x)}</strong>
                        {nombre > 1 ? `, ${nombre} objets : ${objets.map(mesure).join(" ; ")}` : `, ${mesure(x)}`}
                        <br />
                        <span className="aide">
                          Code CNIG <a href={lienPage(URL_CNIG, x.page_cnig) ?? URL_CNIG} target="_blank" rel="noopener noreferrer">{x.typepsc}-{x.stypepsc}</a>
                          {x.libelle_cnig ? ` (${x.libelle_cnig})` : ""}.{" "}
                          {x.url ? <a href={lienPage(x.url, x.page) ?? x.url} target="_blank" rel="noopener noreferrer">
                            {x.page ? `Règlement, page ${x.page}` : "Pièce du règlement"}{x.section ? ` : ${x.section}` : ""}
                          </a> : "Page du règlement non trouvée."}
                          {x.effet_inconnu ? " Effet non classé : à lire dans le règlement." : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
            {!faits.regles.prescriptions.length && <p>Aucune prescription du PLUi sur la parcelle.</p>}
            <Pourquoi source="méthodes d'UrbaScope, bloc A" lien={METHODES}>
              L'OAP paysage (18-05) et les secteurs de stationnement (44-00) couvrent toutes les parcelles.
              Comme le règlement de zone, ils s'appliquent partout : ils restent listés sans abaisser l'avis.
            </Pourquoi>
          </details>

          <BlocServitudes faits={faits} />
          <BlocPreemption faits={faits} />
          <BlocRisques faits={faits} />
          <BlocAutorisations faits={faits} projet={projet} />
          <BlocEvolution faits={faits} ouvrir={(idu) => maj({ idu })} />

          <details>
            <summary>Sources ({faits.sources.length})</summary>
            <ul className="aide">
              {faits.sources.map((s) => (
                <li key={s.source_id}>{s.nom}, {s.producteur}, {s.licence}{s.version ? `, ${s.version}` : ""}. Téléchargé le {dateFr(s.date_telechargement)}.</li>
              ))}
            </ul>
          </details>
          <div className="actions">
            <button type="button" onClick={() => exporterDroitPdf(faits, avis, projet, carte)}>Exporter la fiche en PDF</button>
            <button type="button" onClick={() => navigator.clipboard.writeText(location.href).then(() => setCopie(true))}>
              {copie ? "Lien copié" : "Copier le lien"}
            </button>
          </div>
        </section>
      )}
    </div>
  );

  return (
    <>
      {cible && createPortal(panneau, cible)}
      <PiedCarte ids={["gpu_plui", "gam_reglement", "gpu_sup", "gam_liste_sup", "gam_atlas_preemption", "georisques_wfs", "ddt38_pprt", "sdes_sitadel", "gpu_plui_versions", "etalab_cadastre"]} />
    </>
  );
}
