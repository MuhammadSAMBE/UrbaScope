// Accueil : la frise des versions du PLUi, trois changements réels et la recherche d'une parcelle.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { MajEtat } from "../App";
import { urlSource, useCarte } from "../carte/Carte";
import { expressionCouleurZone } from "../carte/couleurs";
import { Frise } from "../composants/Frise";
import { PiedCarte } from "../composants/PiedCarte";
import { Recherche } from "../composants/Recherche";
import { MENTION } from "../config";
import { TABLEAU_PROCEDURES, paire, versions, type Paire, type Version } from "../donnees/memoire";

// Changements relus le 31/12/2026 dans les archives CNIG et le règlement écrit par zone (pages citées).
// Surface et parcelles : calcul de la mémoire du PLUi, mêmes règles que l'espace.
export const CHANGEMENTS = [
  {
    titre: "Saint-Martin-d'Hères, modification n° 1 du 16/12/2022",
    texte: "93 ha passent de UD1 à UD2 : hauteur maximale de 13 m à 10 m, emprise au sol non réglementée puis limitée à 35 %.",
    source: "Dépôts du 22/04/2022 et du 16/12/2022 ; règlement UD1 p. 12 et 13, UD2 p. 13 ; tableau des procédures p. 4.",
    page: 4, avant: "20220422", apres: "20221216", bbox: [5.7432, 45.1603, 5.7765, 45.1954] as [number, number, number, number],
  },
  {
    titre: "Domène, modification n° 2 du 05/07/2024",
    texte: "79 ha passent de UD2 à UD3 : emprise au sol de 35 % à 25 %, hauteur inchangée à 10 m. La procédure n'a pas de dépôt propre.",
    source: "Dépôts du 08/03/2024 et du 15/01/2025 ; règlement UD2 p. 13, UD3 p. 14 ; tableau des procédures p. 6.",
    page: 6, avant: "20240308", apres: "20250115", bbox: [5.8206, 45.1948, 5.8533, 45.21] as [number, number, number, number],
  },
  {
    titre: "Sassenage, modification n° 4 du 07/11/2025",
    texte: "25 ha de zone à urbaniser bloquée (AU) deviennent agricoles (A). Le changement n'apparaît qu'au dépôt du 05/03/2026.",
    source: "Dépôts du 07/11/2025 (deux dépôts) et du 05/03/2026 ; tableau des procédures p. 8.",
    page: 8, avant: "20251107", apres: "20260305", bbox: [5.6425, 45.2002, 5.6815, 45.2131] as [number, number, number, number],
  },
];
const FOND_PLAN = new Set(["fond-plan", "fond-ortho"]);
const MES_COUCHES = ["ac-zonage", "ac-commune"];
const nombre = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 0 });

export function Accueil({ maj }: { maj: MajEtat }) {
  const carte = useCarte()!;
  const cible = document.getElementById("panneau-contenu");
  const [liste, setListe] = useState<Version[]>([]);
  const [total, setTotal] = useState<Paire | null>(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    versions().then((v) => {
      setListe(v);
      return paire(v[0].version, v[v.length - 1].version).then(setTotal);
    }).catch(() => setErreur(true));
  }, []);

  useEffect(() => {
    if (!carte.getLayer("ac-zonage")) {
      const src = (n: string) => ({ source: urlSource(n), "source-layer": n });
      carte.addLayer({ id: "ac-zonage", type: "fill", ...src("zone_urba"), paint: { "fill-color": expressionCouleurZone("cnig") as never, "fill-opacity": 0.35 } });
      carte.addLayer({ id: "ac-commune", type: "line", ...src("commune"), paint: { "line-color": "#1d3557", "line-width": 1 } });
    }
    // Les autres espaces laissent leurs couches sur la carte : l'accueil ne montre que le zonage et les communes.
    const cachees = carte.getStyle().layers.map((l) => l.id).filter((id) => !FOND_PLAN.has(id) && !MES_COUCHES.includes(id));
    for (const id of cachees) carte.setLayoutProperty(id, "visibility", "none");
    for (const id of MES_COUCHES) carte.setLayoutProperty(id, "visibility", "visible");
    return () => { for (const id of MES_COUCHES) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", "none"); };
  }, [carte]);

  const memoire = (avant: string, apres: string, bbox?: [number, number, number, number]) => {
    if (bbox) carte.fitBounds(bbox, { padding: 40, duration: 0 });
    maj({ espace: "memoire", avant, apres, idu: null });
  };
  const premiere = liste[0]?.version;
  const derniere = liste[liste.length - 1]?.version;

  const panneau = (
    <div className="accueil">
      <h1>UrbaScope</h1>
      <p className="but">Six ans de règles d'urbanisme à Grenoble : ce qui a changé, où, et ce qui s'est construit ensuite.</p>
      <p className="aide">PLUi de Grenoble-Alpes Métropole, 49 communes, données ouvertes seulement.</p>

      {premiere && derniere && <Frise versions={liste} avant={premiere} apres={derniere} compacte onChoix={(a, b) => memoire(a, b)} />}
      {erreur && <p className="erreur" role="alert">Versions du PLUi indisponibles.</p>}
      {total && (
        <dl className="chiffres">
          <div><dt>{liste.length}</dt><dd>versions du PLUi déposées depuis le 28/05/2020</dd></div>
          <div><dt>{nombre(total.surface_ha)} ha</dt><dd>de zonage changé entre la première et la dernière, dans {total.nb_communes} communes</dd></div>
          <div><dt>{nombre(total.parcelles)}</dt><dd>parcelles touchées sur plus de 5 % de leur surface</dd></div>
        </dl>
      )}

      <h2>Trois changements réels</h2>
      <ul className="changements-reels">
        {CHANGEMENTS.map((c) => (
          <li key={c.titre}>
            <button type="button" onClick={() => memoire(c.avant, c.apres, c.bbox)}>
              <strong>{c.titre}</strong>
              <span>{c.texte}</span>
              <small>{c.source}</small>
            </button>
          </li>
        ))}
      </ul>
      <p className="aide">
        Source des procédures : <a href={TABLEAU_PROCEDURES} target="_blank" rel="noopener noreferrer">tableau des procédures d'évolution du PLUi</a>.
      </p>

      <h2>Une parcelle</h2>
      <Recherche onChoix={(r) => {
        carte.fitBounds(r.bbox, { padding: 40, maxZoom: r.type === "commune" ? 14 : 18, duration: 600 });
        if (r.type === "parcelle") maj({ espace: "droit", idu: r.code, projet: "maison" });
        else maj({ espace: "droit" });
      }} />
      <p className="mention" role="note">{MENTION}</p>
    </div>
  );

  return (
    <>
      {cible && createPortal(panneau, cible)}
      <PiedCarte ids={["gpu_plui_memoire", "metro_tableau_procedures", "etalab_cadastre"]} />
    </>
  );
}
