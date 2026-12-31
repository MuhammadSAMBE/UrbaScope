// Guide d'utilisation, lisible en une minute.
import { useEffect, useRef, useState } from "react";
import { MODE } from "../config";
import { communesDemo } from "../donnees/droit";

const AVIS = [
  { niveau: "favorable", nom: "Favorable", texte: "aucune règle publiée ne s'oppose au projet." },
  { niveau: "sous_conditions", nom: "Sous conditions", texte: "le projet est possible s'il respecte une règle : emprise, opération d'ensemble, avis de l'ABF." },
  { niveau: "a_verifier", nom: "À vérifier", texte: "les données publiées ne tranchent pas, un document reste à lire." },
  { niveau: "defavorable", nom: "Défavorable", texte: "une règle publiée interdit le projet sur toute la parcelle." },
];

export function Guide({ fermer, ouvrir }: { fermer: () => void; ouvrir: (idu: string) => void }) {
  const boite = useRef<HTMLDialogElement>(null);
  const [couverture, setCouverture] = useState("Les 49 communes de la Métropole.");

  useEffect(() => {
    const d = boite.current;
    if (d && !d.open) d.showModal();
    if (MODE !== "demo") return;
    communesDemo().then((c) => {
      const v = Object.values(c);
      const autres = v.filter((x) => x.perimetre === "parcelles_modifiees");
      setCouverture(`Démo : toutes les parcelles de Grenoble, Meylan et Vaulnaveys-le-Haut, et ${autres.reduce((s, x) => s + x.parcelles, 0)} parcelles `
        + `dont la règle a changé dans ${autres.length} autres communes.`);
    }).catch(() => setCouverture("Démo : Grenoble, Meylan et Vaulnaveys-le-Haut."));
  }, []);

  return (
    <dialog ref={boite} className="guide" aria-labelledby="titre-guide" onClose={fermer} onCancel={fermer}>
      <div className="guide-tete">
        <h2 id="titre-guide">Guide</h2>
        <button type="button" onClick={fermer} aria-label="Fermer le guide">Fermer</button>
      </div>
      <h3>À quoi ça sert</h3>
      <p>Voir comment le zonage du PLUi a changé depuis 2020, et où.</p>
      <p>Puis, sur une parcelle, savoir ce que les règles permettent, ce qui bloque et ce qui reste à vérifier.</p>
      <h3>Mémoire du PLUi</h3>
      <ol>
        <li>Choisir deux dates sur la frise, ou cliquer sur un point : il est comparé à la version d'avant.</li>
        <li>Lire les changements par nature, puis cliquer sur un morceau pour voir la hauteur et l'emprise avant et après.</li>
        <li>Au zoom 15, cliquer sur une parcelle pour voir son histoire, version par version.</li>
        <li>Modification n°3 : comparer ce que la notice annonçait à ce que les versions montrent, pour trois communes.</li>
        <li>Et après : lire les autorisations et les ventes avant et après une procédure. Ce sont des effectifs, pas une preuve.</li>
      </ol>
      <h3>Fiche parcelle</h3>
      <ol>
        <li>Chercher une parcelle par adresse, commune ou référence cadastrale. Ou cliquer sur la carte, au zoom 15.</li>
        <li>Choisir le projet : maison, extension, division, démolition ou clôture.</li>
        <li>Lire l'avis, puis les points décisifs et ce qu'il reste à vérifier.</li>
      </ol>
      <h3>Les quatre avis</h3>
      <ul className="guide-avis">
        {AVIS.map((a) => <li key={a.niveau} className={`raison-${a.niveau}`}><strong>{a.nom}</strong> : {a.texte}</li>)}
      </ul>
      <h3>Limites</h3>
      <ul>
        <li>Document d'information sans valeur juridique. Seul le document approuvé par la collectivité fait foi.</li>
        <li>{couverture}</li>
        <li>Zonage des plans de prévention des risques naturels lu à Grenoble et Meylan seulement. Ailleurs, dans l'enveloppe d'un plan, l'avis reste « à vérifier ».</li>
      </ul>
      <h3>Exemple</h3>
      <button type="button" className="guide-exemple" onClick={() => ouvrir("38529000AK0002")}>
        Ouvrir la fiche de Vaulnaveys-le-Haut, AK 2
      </button>
    </dialog>
  );
}
