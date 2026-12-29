// Bloc F de la fiche parcelle : ce qui a changé entre deux versions du PLUi, et les parcelles touchées dans la commune.
import { useEffect, useState } from "react";
import { changementsDeRegle, evolutionCommune, type Changement, type EvolutionCommune, type FaitsDroit } from "../donnees/droit";
import { Pourquoi } from "../composants/Explication";
const METHODES = "https://github.com/MuhammadSAMBE/UrbaScope/blob/main/docs/methodes.md";

const dateV = (v: string) => `${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}`;
const NATURES: Record<Changement["nature"], string> = {
  zone: "Zonage modifié", ajout: "Prescription ajoutée", suppression: "Prescription supprimée", extension: "Prescription étendue",
  "réduction": "Prescription réduite", "libellé": "Libellé modifié", correction: "Correction d'écriture", "pièce": "Lien modifié",
};

export function BlocEvolution({ faits, ouvrir }: { faits: FaitsDroit; ouvrir: (idu: string) => void }) {
  const e = faits.evolution;
  const [commune, setCommune] = useState<EvolutionCommune | null>(null);
  const [voirListe, setVoirListe] = useState(false);
  useEffect(() => {
    if (!voirListe || commune?.insee === faits.parcelle.insee) return;
    evolutionCommune(faits.parcelle.insee).then(setCommune).catch(() => setCommune(null));
  }, [voirListe, faits.parcelle.insee, commune]);
  if (!e) return null;
  const regle = changementsDeRegle(e);
  const autres = e.changements.filter((c) => !regle.includes(c));
  const touchees = commune?.parcelles.filter((p) => p.change_regle) ?? [];
  return (
    <details>
      <summary>F. Ce qui a changé</summary>
      <p className="aide">PLUi du {dateV(e.versions.avant)} comparé à celui du {dateV(e.versions.apres)}, archives déposées sur le Géoportail de l'urbanisme.</p>
      <Pourquoi source="méthodes d'UrbaScope, bloc F" lien={METHODES}>
        Un objet retracé à l'identique diffère de 0,01 m² au plus : seuls les écarts de plus de 1 m² comptent.
        Sous 5 % de la parcelle, l'écart peut venir du calage avec le cadastre : il est marqué « en limite ».
      </Pourquoi>
      {regle.length ? (
        <table>
          <thead><tr><th scope="col">Changement</th><th scope="col">Avant</th><th scope="col">Après</th><th scope="col">Conséquence</th></tr></thead>
          <tbody>
            {regle.map((c, i) => (
              <tr key={i}>
                <td>
                  <strong>{NATURES[c.nature]}</strong><br />
                  <span className="aide">{c.typepsc ? `Code CNIG ${c.typepsc}-${c.stypepsc}. ${c.objet}` : c.objet}</span>
                </td>
                <td>{c.avant}</td>
                <td>{c.apres}</td>
                <td>{c.consequence}{c.en_limite && <><br /><span className="aide">En limite : moins de 5 % de la parcelle, à vérifier sur le plan.</span></>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p>Aucune règle du PLUi changée sur la parcelle entre ces deux versions.</p>}
      {autres.length > 0 && (
        <p className="aide">
          Sans effet sur la règle : {autres.map((c) => `${NATURES[c.nature].toLowerCase()} (${c.avant} devient ${c.apres})`).join(" ; ")}.
        </p>
      )}
      <p>
        <button type="button" onClick={() => setVoirListe(!voirListe)}>
          {voirListe ? "Masquer" : "Voir"} les parcelles touchées dans la commune
        </button>
      </p>
      {voirListe && commune && (
        <>
          <p className="aide">
            {touchees.length} parcelle(s) avec une règle changée à {faits.parcelle.commune},
            dont {touchees.filter((p) => p.change_regle_net).length} sur au moins 5 % de leur surface.
            {" "}{commune.parcelles.length - touchees.length} autre(s) avec une correction d'écriture ou un lien modifié.
          </p>
          <ul className="liste-parcelles">
            {touchees.map((p) => (
              <li key={p.idu}>
                <button type="button" className="lien" onClick={() => ouvrir(p.idu)}>{p.idu.slice(5, 8) === "000" ? "" : `${p.idu.slice(5, 8)} `}{p.idu.slice(8, 10)} {p.idu.slice(10)}</button>
                {" "}<span className="aide">{p.natures.filter((n) => n !== "correction" && n !== "pièce").map((n) => NATURES[n].toLowerCase()).join(", ")}{p.change_regle_net ? "" : ", en limite"}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
