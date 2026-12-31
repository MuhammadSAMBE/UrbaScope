// Mémoire du PLUi : comment les règles ont changé depuis 2020, où, et parcelle par parcelle.
import type { GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { MajEtat } from "../App";
import { urlSource, useCarte } from "../carte/Carte";
import { LIBELLES_TYPEZONE } from "../carte/couleurs";
import { Pourquoi, Question } from "../composants/Explication";
import { Frise } from "../composants/Frise";
import { PiedCarte } from "../composants/PiedCarte";
import { MENTION, MODE } from "../config";
import { communes, parcelleAuPoint } from "../donnees/acces";
import {
  CLASSES, TABLEAU_PROCEDURES, comparer, dateCourte, histoire, paire, regles, versions,
  type Classe, type Histoire, type Morceau, type Paire, type RegleZone, type Version,
} from "../donnees/memoire";
import type { EtatVue } from "../etat/url";
import { MemoireAnnonce } from "./MemoireAnnonce";
import { MemoireApres } from "./MemoireApres";

const FOND = new Set(["fond-plan", "fond-ortho"]);
const COUCHES = ["mem-fond", "mem-contour", "mem-choisi", "mem-commune", "mem-parcelle", "mem-parcelle-clic", "mem-parcelle-choisie"];
const ZOOM_PARCELLES = 15;
const ha = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ha`;
const nb = (n: number) => n.toLocaleString("fr-FR");
const expressionClasse = ["match", ["get", "classe"], ...Object.entries(CLASSES).flatMap(([k, v]) => [k, v.couleur]), "#777777"];

export function Memoire({ etat, maj }: { etat: EtatVue; maj: MajEtat }) {
  const carte = useCarte()!;
  const cible = document.getElementById("panneau-contenu");
  const [liste, setListe] = useState<Version[]>([]);
  const [reglesZones, setRegles] = useState<RegleZone[]>([]);
  const [donnees, setDonnees] = useState<Paire | null>(null);
  const [choisi, setChoisi] = useState<Morceau | null>(null);
  const [surligne, setSurligne] = useState<number[]>([]);
  const [hist, setHist] = useState<Histoire | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    versions().then(setListe).catch((e: Error) => setErreur(e.message));
    regles().then(setRegles).catch(() => setRegles([]));
  }, []);

  const premiere = liste[0]?.version;
  const derniere = liste[liste.length - 1]?.version;
  const avant = etat.avant ?? premiere;
  const apres = etat.apres ?? derniere;

  useEffect(() => {
    if (!avant || !apres) return;
    setDonnees(null);
    setChoisi(null);
    setSurligne([]);
    // Une réponse lente d'un choix précédent ne doit pas remplacer celle du choix en cours.
    let actuel = true;
    paire(avant, apres).then((d) => { if (actuel) setDonnees(d); }).catch((e: Error) => { if (actuel) setErreur(e.message); });
    return () => { actuel = false; };
  }, [avant, apres]);

  useEffect(() => {
    if (!etat.idu) { setHist(null); return; }
    let actuel = true;
    setHist(null);
    histoire(etat.idu).then((h) => { if (actuel) setHist(h); }).catch(() => { if (actuel) setHist(null); });
    return () => { actuel = false; };
  }, [etat.idu]);

  // Couches de l'espace : morceaux changés colorés par classe, communes, parcelles au zoom 15.
  useEffect(() => {
    if (!carte.getSource("mem-morceaux")) {
      carte.addSource("mem-morceaux", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      const src = (n: string) => ({ source: urlSource(n), "source-layer": n });
      carte.addLayer({ id: "mem-fond", type: "fill", source: "mem-morceaux", paint: { "fill-color": expressionClasse as never, "fill-opacity": 0.6 } });
      carte.addLayer({ id: "mem-contour", type: "line", source: "mem-morceaux", paint: { "line-color": expressionClasse as never, "line-width": 1.2 } });
      carte.addLayer({ id: "mem-choisi", type: "line", source: "mem-morceaux", filter: ["==", ["id"], -1], paint: { "line-color": "#FFD400", "line-width": 4 } });
      carte.addLayer({ id: "mem-commune", type: "line", ...src("commune"), paint: { "line-color": "#1d3557", "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.8, 14, 2.5] } });
      carte.addLayer({ id: "mem-parcelle", type: "line", ...src("parcelle"), minzoom: ZOOM_PARCELLES, paint: { "line-color": "#333", "line-width": 0.5, "line-opacity": 0.6 } });
      carte.addLayer({ id: "mem-parcelle-clic", type: "fill", ...src("parcelle"), minzoom: ZOOM_PARCELLES, paint: { "fill-color": "#000", "fill-opacity": 0 } });
      carte.addLayer({ id: "mem-parcelle-choisie", type: "line", ...src("parcelle"), filter: ["==", ["get", "idu"], ""], paint: { "line-color": "#FFD400", "line-width": 4 } });
    }
    const autres = carte.getStyle().layers.map((l) => l.id).filter((id) => !FOND.has(id) && !COUCHES.includes(id));
    for (const id of autres) carte.setLayoutProperty(id, "visibility", "none");
    for (const id of COUCHES) carte.setLayoutProperty(id, "visibility", "visible");
    return () => { for (const id of COUCHES) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", "none"); };
  }, [carte]);

  useEffect(() => {
    (carte.getSource("mem-morceaux") as GeoJSONSource | undefined)?.setData(donnees?.morceaux ?? { type: "FeatureCollection", features: [] });
  }, [carte, donnees]);
  useEffect(() => {
    const ids = choisi ? [choisi.id] : surligne;
    carte.setFilter("mem-choisi", ["in", ["id"], ["literal", ids]]);
  }, [carte, choisi, surligne]);
  useEffect(() => { carte.setFilter("mem-parcelle-choisie", ["==", ["get", "idu"], etat.idu ?? ""]); }, [carte, etat.idu]);

  // Clic : le morceau changé sous le curseur, et la parcelle pour son histoire.
  useEffect(() => {
    const surClic = async (e: MapLayerMouseEvent) => {
      const m = carte.queryRenderedFeatures(e.point, { layers: ["mem-fond"] })[0];
      setChoisi(m ? (m.properties as Morceau) : null);
      setSurligne([]);
      const p = carte.queryRenderedFeatures(e.point, { layers: ["mem-parcelle-clic"] })[0];
      if (p?.properties?.idu) { maj({ idu: String(p.properties.idu) }); setMessage(null); return; }
      const idu = MODE === "complet" ? await parcelleAuPoint(e.lngLat.lng, e.lngLat.lat) : null;
      if (idu) { maj({ idu }); setMessage(null); }
      else if (carte.getZoom() < ZOOM_PARCELLES) setMessage(`Pour l'histoire d'une parcelle, approchez-vous (zoom ${ZOOM_PARCELLES}).`);
    };
    const main = () => (carte.getCanvas().style.cursor = "pointer");
    const normal = () => (carte.getCanvas().style.cursor = "");
    carte.on("click", surClic);
    carte.on("mouseenter", "mem-fond", main);
    carte.on("mouseleave", "mem-fond", normal);
    return () => { carte.off("click", surClic); carte.off("mouseenter", "mem-fond", main); carte.off("mouseleave", "mem-fond", normal); };
  }, [carte, maj]);

  const parLibelle = useMemo(() => new Map(reglesZones.map((r) => [r.libelle, r])), [reglesZones]);
  const periode = liste.filter((v) => avant && apres && v.version > avant && v.version <= apres);
  const ecartes = periode.flatMap((v) => (v.depots_ecartes ?? []).map((d) => ({ v, d })));

  const cadrer = (ids?: number[]) => {
    const f = (donnees?.morceaux.features ?? []).filter((g) => !ids || ids.includes(Number(g.id)));
    if (!f.length) return;
    let [x0, y0, x1, y1] = [180, 90, -180, -90];
    const visiter = (c: unknown): void => {
      if (typeof (c as number[])[0] === "number") {
        const [x, y] = c as number[];
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      } else (c as unknown[]).forEach(visiter);
    };
    for (const g of f) if (g.geometry.type === "Polygon") visiter(g.geometry.coordinates);
    carte.fitBounds([x0, y0, x1, y1], { padding: 40, duration: 600 });
  };

  const panneau = (
    <div className="memoire">
      <h1>Mémoire du PLUi</h1>
      <Question question="Comment les règles ont-elles changé depuis 2020, et où ?" pour="élus, services d'urbanisme, bureaux d'études, habitants" />
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {avant && apres && (
        <Frise versions={liste} avant={avant} apres={apres} onChoix={(a, b) => maj({ avant: a, apres: b, idu: etat.idu })} />
      )}

      {donnees && (
        <section aria-live="polite">
          <h2>Du {dateCourte(donnees.avant)} au {dateCourte(donnees.apres)}</h2>
          {donnees.surface_ha === 0 ? (
            <p className="avis">Zonage inchangé entre ces deux dates. Le règlement écrit, les prescriptions ou les annexes ont pu changer.</p>
          ) : (
            <dl className="chiffres chiffres-ligne">
              <div><dt>{ha(donnees.surface_ha)}</dt><dd>de zonage changé</dd></div>
              <div><dt>{nb(donnees.parcelles)}</dt><dd>parcelles touchées à plus de 5 %</dd></div>
              <div><dt>{donnees.nb_communes}</dt><dd>communes</dd></div>
            </dl>
          )}
          {donnees.surface_ha > 0 && <button type="button" onClick={() => cadrer()}>Cadrer la carte sur les changements</button>}

          {donnees.classes.length > 0 && (
            <>
              <h3>Nature des changements</h3>
              <table className="tableau-memoire">
                <thead><tr><th>Classe</th><th>Surface</th><th>Parcelles</th></tr></thead>
                <tbody>
                  {donnees.classes.map((c) => (
                    <tr key={c.classe}>
                      <td><span className="pastille" style={{ background: CLASSES[c.classe].couleur }} /> {CLASSES[c.classe].libelle}</td>
                      <td>{ha(c.surface_ha)}</td><td>{nb(c.parcelles)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {choisi && <DetailMorceau m={choisi} ra={parLibelle.get(choisi.lib_avant)} rb={parLibelle.get(choisi.lib_apres)} />}
          {!choisi && donnees.surface_ha > 0 && <p className="aide">Cliquez sur une zone colorée pour voir sa règle avant et après.</p>}

          <h3>Procédures de la période</h3>
          <ul className="liste-simple">
            {periode.flatMap((v) => (v.procedures ?? []).map((p) => (
              <li key={`${v.version}-${p.procedure}`}>
                {p.procedure}{p.reglement_graphique ? ", règlement graphique modifié" : ", annexes seulement"}
                {!p.depot_propre && <>, publiée avec le dépôt du {dateCourte(v.version)}</>}
                {" "}(<a href={`${TABLEAU_PROCEDURES}#page=${p.page}`} target="_blank" rel="noopener noreferrer">tableau des procédures, p. {p.page}</a>)
              </li>
            )))}
          </ul>
          {ecartes.map(({ v, d }) => (
            <p key={d.gpu_id} className="avis">
              Le {dateCourte(v.version)}, le Géoportail garde deux dépôts. UrbaScope retient le dernier, déposé le {new Date(v.depot).toLocaleDateString("fr-FR")}.
              {d.zonage_identique_a.length > 0 && !d.zonage_identique_a.includes(v.version)
                ? <> Le dépôt écarté du {new Date(d.depot).toLocaleDateString("fr-FR")} porte déjà le zonage publié le {dateCourte(d.zonage_identique_a[0])} : ses changements apparaissent ici à cette date.</>
                : <> Le dépôt écarté a le même zonage.</>}
            </p>
          ))}

          {donnees.communes.length > 0 && (
            <>
              <h3>Bilan par commune</h3>
              <table className="tableau-memoire">
                <thead><tr><th>Commune</th><th>Surface</th><th>Parcelles</th></tr></thead>
                <tbody>
                  {donnees.communes.map((c) => <tr key={c.insee}><td>{c.nom}</td><td>{ha(c.surface_ha)}</td><td>{nb(c.parcelles)}</td></tr>)}
                </tbody>
              </table>
            </>
          )}
        </section>
      )}

      {message && <p className="avis" role="status">{message}</p>}
      <MemoireAnnonce avant={avant} apres={apres} aller={(a, b) => maj({ avant: a, apres: b, idu: etat.idu })}
                      surligne={surligne} surligner={(ids) => { setChoisi(null); setSurligne(ids); cadrer(ids); }} />
      <MemoireApres avant={avant} apres={apres} ouvrirSobriete={() => maj({ espace: "sobriete", onglet: "consommation" })} />

      {etat.idu && <HistoireParcelle idu={etat.idu} h={hist} liste={liste} ouvrir={() => maj({ espace: "droit", idu: etat.idu, projet: "maison" })} />}

      <Pourquoi source="archives CNIG du Géoportail de l'urbanisme et règlement écrit par zone de Grenoble-Alpes Métropole">
        Une zone compte comme changée si son libellé diffère entre les deux dates. Les morceaux de moins de 50 m² et les bandes de moins
        de 2 m de large sont écartés : ils viennent du retracé des limites. Une parcelle est touchée si plus de 5 % de sa surface change,
        sur le cadastre actuel. Hauteur et emprise viennent du règlement en vigueur, seul publié : une zone a pu avoir d'autres valeurs
        avant. Une valeur fixée seulement par un plan graphique est « non lisible ».
      </Pourquoi>
      <p className="mention" role="note">{MENTION}</p>
    </div>
  );

  return (
    <>
      {cible && createPortal(panneau, cible)}
      <div className="legende-carte" aria-label="Légende">
        <strong>Changement de zone</strong>
        <ul className="legende">
          {(Object.keys(CLASSES) as Classe[]).map((k) => (
            <li key={k}><span className="pastille" style={{ background: CLASSES[k].couleur }} />{CLASSES[k].libelle}</li>
          ))}
        </ul>
      </div>
      <PiedCarte ids={["gpu_plui_memoire", "metro_tableau_procedures", "metro_reglement_zone", "metro_notice_modification3", "sdes_sitadel", "etalab_dvf", "etalab_cadastre"]} />
    </>
  );
}

function DetailMorceau({ m, ra, rb }: { m: Morceau; ra?: RegleZone; rb?: RegleZone }) {
  const lignes = comparer(ra, rb);
  return (
    <div className="detail-morceau">
      <h3>{m.lib_avant} devient {m.lib_apres}</h3>
      <p>
        <span className="pastille" style={{ background: CLASSES[m.classe].couleur }} /> {CLASSES[m.classe].libelle}, {nb(m.surface_m2)} m².
        {" "}Type {LIBELLES_TYPEZONE[m.type_avant]?.toLowerCase() ?? m.type_avant} puis {LIBELLES_TYPEZONE[m.type_apres]?.toLowerCase() ?? m.type_apres}.
        {m.nouveau && " Le libellé d'arrivée n'existait pas à la date de départ."}
      </p>
      {lignes ? (
        <table className="tableau-memoire">
          <thead><tr><th>Règlement en vigueur</th><th>{m.lib_avant}</th><th>{m.lib_apres}</th></tr></thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.critere}>
                <th scope="row">{l.critere}</th>
                <td>{l.lienAvant ? <a href={l.lienAvant} target="_blank" rel="noopener noreferrer">{l.avant}</a> : l.avant}</td>
                <td>{l.lienApres ? <a href={l.lienApres} target="_blank" rel="noopener noreferrer">{l.apres}</a> : l.apres}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="aide">Hauteur et emprise non lues pour cette zone : la classe vient du type de zone.</p>
      )}
      {(ra?.note || rb?.note) && <p className="aide">{[ra?.note && `${m.lib_avant} : ${ra.note}`, rb?.note && `${m.lib_apres} : ${rb.note}`].filter(Boolean).join(". ")}.</p>}
    </div>
  );
}

function HistoireParcelle({ idu, h, liste, ouvrir }: { idu: string; h: Histoire | null; liste: Version[]; ouvrir: () => void }) {
  const [nom, setNom] = useState(idu.slice(0, 5));
  useEffect(() => { communes().then((c) => setNom(c.find((x) => x.insee === idu.slice(0, 5))?.nom ?? idu.slice(0, 5))).catch(() => undefined); }, [idu]);
  // Versions successives de même zonage regroupées en périodes : une ligne par zonage.
  const periodes: { debut: string; fin: string; zones: string }[] = [];
  for (const v of h?.versions ?? []) {
    const p = periodes[periodes.length - 1];
    if (p && p.zones === v.zones) p.fin = v.version;
    else periodes.push({ debut: v.version, fin: v.version, zones: v.zones });
  }
  return (
    <section className="histoire">
      <h3>Parcelle {idu.slice(8, 10).replace(/^0/, "")} {Number(idu.slice(10))}, {nom}</h3>
      {!h ? <p className="aide">Chargement…</p> : periodes.length === 0 ? (
        <p>Aucun changement de zone retenu sur cette parcelle depuis le {dateCourte(liste[0]?.version ?? "20200528")}.</p>
      ) : (
        <table className="tableau-memoire">
          <thead><tr><th>Période</th><th>Zones</th></tr></thead>
          <tbody>
            {periodes.map((p) => (
              <tr key={p.debut}>
                <td>{p.debut === p.fin ? dateCourte(p.debut) : `${dateCourte(p.debut)} au ${dateCourte(p.fin)}`}</td>
                <td>{p.zones}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {h && h.changements.length > 0 && (
        <p className="aide">
          {h.changements.map((c) => `${dateCourte(c.apres)} : ${CLASSES[c.classe].libelle.toLowerCase()} sur ${Math.round(c.part * 100)} % de la parcelle`).join(" ; ")}.
        </p>
      )}
      <button type="button" onClick={ouvrir}>Ouvrir la fiche de la parcelle</button>
    </section>
  );
}
