// Et après : autorisations et ventes avant et après une procédure, sur les parcelles changées et leurs voisines.
// Ce sont des effectifs, pas une mesure d'effet : le panneau le dit et ne compare pas les groupes trop petits.
import { useEffect, useState } from "react";
import { Pourquoi } from "../composants/Explication";
import { CLASSES, apresChangement, dateCourte, pour100, type Apres, type Classe, type LigneApres } from "../donnees/memoire";

// En dessous, le groupe des parcelles changées est trop petit pour être comparé à ses voisines.
const MIN_COMPARAISON = 5;
const TYPOLOGIES: Record<string, string> = {
  appartement_ancien: "Appartement ancien", appartement_neuf: "Appartement neuf", maison: "Maison", terrain_a_batir: "Terrain à bâtir",
};
const nb = (n: number) => n.toLocaleString("fr-FR");
const mois = (jours: number) => Math.round(jours / 30.44);
const dateIso = (d: string) => d.slice(0, 10).replaceAll("-", "");

function Cellule({ avant, apres, parcelles }: { avant: number | null; apres: number | null; parcelles: number }) {
  if (avant === null || apres === null) return <td className="aide">fenêtre trop courte</td>;
  const a = pour100(avant, parcelles);
  const b = pour100(apres, parcelles);
  return (
    <td>
      {nb(avant)} puis {nb(apres)}
      <small className="aide">{a?.toLocaleString("fr-FR")} puis {b?.toLocaleString("fr-FR")} pour 100</small>
    </td>
  );
}

export function MemoireApres({ avant, apres, ouvrirSobriete }: { avant?: string; apres?: string; ouvrirSobriete: () => void }) {
  const [d, setD] = useState<Apres | null>(null);
  const [choix, setChoix] = useState<string | null>(null);
  useEffect(() => { apresChangement().then(setD).catch(() => setD(null)); }, []);
  if (!d || d.passages.length === 0) return null;

  // Par défaut : le passage affiché sur la frise s'il en est un, sinon le dernier mesuré sur les deux sources.
  const duPassage = d.passages.find((p) => p.precedente === avant && p.version === apres)?.version;
  const defaut = [...d.passages].reverse().find((p) => p.jours_sitadel && p.jours_dvf)?.version ?? d.passages[0].version;
  const version = choix ?? duPassage ?? defaut;
  const passage = d.passages.find((p) => p.version === version)!;
  const lignes = d.lignes.filter((l) => l.version === version);
  const classes = (Object.keys(CLASSES) as Classe[]).filter((c) => lignes.some((l) => l.classe === c));
  const ligne = (c: Classe, g: LigneApres["groupe"]) => lignes.find((l) => l.classe === c && l.groupe === g);

  return (
    <section className="memoire-apres" aria-labelledby="titre-apres">
      <h2 id="titre-apres">Et après ? Autorisations et ventes</h2>
      <label>
        Procédure{" "}
        <select value={version} onChange={(e) => setChoix(e.target.value)}>
          {d.passages.map((p) => <option key={p.version} value={p.version}>{p.procedures}</option>)}
        </select>
      </label>
      <p className="avis">Ces effectifs ne montrent pas un effet du changement de zone : d'autres causes jouent.</p>
      <p className="aide">
        Date de la procédure : {dateCourte(dateIso(passage.effet))}.
        {passage.jours_sitadel ? ` Autorisations : ${mois(passage.jours_sitadel)} mois avant et ${mois(passage.jours_sitadel)} mois après.` : " Autorisations : moins d'un an de recul."}
        {passage.jours_dvf ? ` Ventes : ${mois(passage.jours_dvf)} mois avant et après.` : " Ventes : moins d'un an de données de part et d'autre."}
      </p>

      {classes.map((c) => {
        const ch = ligne(c, "changees");
        const vo = ligne(c, "voisines");
        if (!ch) return null;
        const rareAut = ch.aut_avant !== null && (ch.aut_avant + (ch.aut_apres ?? 0)) < MIN_COMPARAISON;
        const rareVen = ch.ventes_avant !== null && (ch.ventes_avant + (ch.ventes_apres ?? 0)) < MIN_COMPARAISON;
        return (
          <div key={c} className="apres-classe">
            <h3><span className="pastille" style={{ background: CLASSES[c].couleur }} /> {CLASSES[c].libelle}</h3>
            <table className="tableau-memoire tableau-apres">
              <thead><tr><th>Parcelles</th><th>Autorisations</th><th>Ventes</th></tr></thead>
              <tbody>
                {[ch, vo].filter((l): l is LigneApres => !!l).map((l) => (
                  <tr key={l.groupe}>
                    <th scope="row">{nb(l.parcelles)} {l.groupe === "changees" ? "changées" : "voisines"}</th>
                    <Cellule avant={l.aut_avant} apres={l.aut_apres} parcelles={l.parcelles} />
                    <Cellule avant={l.ventes_avant} apres={l.ventes_apres} parcelles={l.parcelles} />
                  </tr>
                ))}
              </tbody>
            </table>
            {(rareAut || rareVen) && (
              <p className="aide">
                Trop peu {rareAut && rareVen ? "d'autorisations et de ventes" : rareAut ? "d'autorisations" : "de ventes"} sur
                les parcelles changées (moins de {MIN_COMPARAISON}) pour comparer aux voisines.
              </p>
            )}
            {ch.lgt_avant !== null && (ch.lgt_avant > 0 || (ch.lgt_apres ?? 0) > 0) && (
              <p className="aide">Logements autorisés sur les parcelles changées : {nb(ch.lgt_avant)} puis {nb(ch.lgt_apres ?? 0)}. Un seul projet peut faire ce total.</p>
            )}
            <Prix ch={ch} vo={vo} />
            {(c === "vers_an" || c === "ouverture") && (
              <button type="button" className="lien" onClick={ouvrirSobriete}>Voir la consommation d'espaces dans Sobriété foncière</button>
            )}
          </div>
        );
      })}

      <Pourquoi source="SDES, Sitadel, et DGFiP, DVF, croisés avec les archives CNIG du PLUi">
        {d.methode} {d.sitadel_parcelle_pct} % des autorisations de logements et de locaux depuis 2020 sont localisées à la parcelle ;
        les autres ne comptent pas. Une parcelle changée a plus de 5 % de sa surface changée ; une voisine n'a aucune part changée.
      </Pourquoi>
    </section>
  );
}

function Prix({ ch, vo }: { ch: LigneApres; vo?: LigneApres }) {
  const typos = Object.keys(TYPOLOGIES).filter((t) => [ch, vo].some((l) => l?.prix?.some((p) => p.typologie === t && p.prix_median !== null)));
  if (typos.length === 0) return null;
  const val = (l: LigneApres | undefined, t: string, periode: "avant" | "apres") => {
    const p = l?.prix?.find((x) => x.typologie === t && x.periode === periode);
    return p?.prix_median ? `${nb(p.prix_median)} €` : "moins de 5 ventes";
  };
  return (
    <details>
      <summary>Prix médian au m², avant puis après</summary>
      <table className="tableau-memoire tableau-apres">
        <thead><tr><th>Type de bien</th><th>Changées</th><th>Voisines</th></tr></thead>
        <tbody>
          {typos.map((t) => (
            <tr key={t}>
              <th scope="row">{TYPOLOGIES[t]}</th>
              <td>{val(ch, t, "avant")} puis {val(ch, t, "apres")}</td>
              <td>{val(vo, t, "avant")} puis {val(vo, t, "apres")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="aide">Plusieurs ventes peuvent porter sur un même immeuble.</p>
    </details>
  );
}
