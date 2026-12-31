// Modification n°3 : ce que la notice du projet annonçait, et ce que les versions du PLUi montrent.
import { useEffect, useState } from "react";
import { Pourquoi } from "../composants/Explication";
import { CLASSES, STATUTS, annonce, dateCourte, lienNotice, type Annonce, type LigneAnnonce } from "../donnees/memoire";

const m2 = (n: number) => (n >= 10000 ? `${(n / 1e4).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ha` : `${n.toLocaleString("fr-FR")} m²`);

export function MemoireAnnonce({ avant, apres, aller, surligne, surligner }: {
  avant?: string; apres?: string; aller: (avant: string, apres: string) => void; surligne: number[]; surligner: (ids: number[]) => void;
}) {
  const [d, setD] = useState<Annonce | null>(null);
  const [erreur, setErreur] = useState(false);
  useEffect(() => { annonce().then(setD).catch(() => setErreur(true)); }, []);
  if (erreur || !d) return null;
  const actif = avant === d.avant && apres === d.apres;

  const compte = (s: LigneAnnonce["statut"]) => d.lignes.filter((l) => l.statut === s).length;
  return (
    <section className="memoire-annonce" aria-labelledby="titre-annonce">
      <h2 id="titre-annonce">Modification n°3 : annoncé et constaté</h2>
      <p>
        Notice du projet relue pour {d.communes.length} communes pilotes. Comparée au passage
        du {dateCourte(d.avant)} au {dateCourte(d.apres)}.
      </p>
      {!actif ? (
        <button type="button" onClick={() => aller(d.avant, d.apres)}>Voir ce passage sur la carte</button>
      ) : (
        <>
          <dl className="chiffres chiffres-ligne">
            <div><dt>{compte("annonce_retrouve")}</dt><dd>{STATUTS.annonce_retrouve.toLowerCase()}</dd></div>
            <div><dt>{compte("annonce_non_retrouve")}</dt><dd>{STATUTS.annonce_non_retrouve.toLowerCase()}</dd></div>
            <div><dt>{compte("constate_non_annonce")}</dt><dd>{STATUTS.constate_non_annonce.toLowerCase()}</dd></div>
          </dl>
          <p className="aide">Une ligne par couple de zones, retrouvé sauf mention. Cliquez sur une ligne pour la voir sur la carte.</p>
          {d.communes.map((c) => {
            const lignes = d.lignes.filter((l) => l.insee === c.insee);
            return (
              <div key={c.insee}>
                <h3>{c.nom}</h3>
                {lignes.length === 0 ? (
                  <p>Aucun changement de zone annoncé ni constaté.</p>
                ) : (
                  <table className="tableau-memoire tableau-annonce">
                    <thead><tr><th>Point</th><th>Changement</th><th>Surface</th></tr></thead>
                    <tbody>
                      {lignes.map((l) => {
                        const lien = lienNotice(d.notice, l.volume, l.page);
                        const choisie = l.ids.length > 0 && l.ids.every((i) => surligne.includes(i)) && surligne.length === l.ids.length;
                        return (
                          <tr key={`${l.point}-${l.lib_avant}-${l.lib_apres}`} className={`statut-${l.statut}${choisie ? " choisie" : ""}`}
                              onClick={() => l.ids.length && surligner(l.ids)}>
                            <td>{l.point ? (lien ? <a href={lien} target="_blank" rel="noopener noreferrer" title={l.titre ?? ""}
                                                       onClick={(e) => e.stopPropagation()}>{l.point}, p. {l.page}</a> : l.point) : "aucun"}</td>
                            <td>
                              {l.statut !== "annonce_retrouve" && <strong className="etiquette">{STATUTS[l.statut]}</strong>}
                              {l.ids.length > 0
                                ? <button type="button" className="lien" aria-pressed={choisie}>{l.lib_avant} devient {l.lib_apres}</button>
                                : <>{l.lib_avant} devient {l.lib_apres}</>}
                              {l.classe && <span className="aide"> ({CLASSES[l.classe].libelle.toLowerCase()})</span>}
                              {l.parcelles.length > 0 && (
                                <span className="aide"> Parcelles citées retrouvées : {l.parcelles_retrouvees.length} sur {l.parcelles.length}.</span>
                              )}
                              {l.partage.length > 0 && <span className="aide"> Mêmes morceaux que {l.partage.join(", ")} : même couple de zones.</span>}
                              {l.lecture && <span className="lecture"> À expliquer. {l.lecture}</span>}
                            </td>
                            <td>{l.morceaux ? m2(l.surface_m2) : "aucun morceau"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                <details>
                  <summary>Points lus : {c.points_lus}</summary>
                  <p className="aide">Sans changement de zone. {c.sans_zonage}</p>
                </details>
              </div>
            );
          })}
        </>
      )}
      <Pourquoi source="notice du projet de modification n°3, volumes 2, 3.1 et 3.2" lien={d.notice}>
        {d.methode}
      </Pourquoi>
    </section>
  );
}
