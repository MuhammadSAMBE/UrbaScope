// Bloc E de la fiche parcelle : autorisation d'urbanisme à prévoir et autorisations délivrées autour.
// Les seuils viennent de service-public.gouv.fr et du tome 1.3 du PLUi, pas d'une lecture directe du Code.
import { formalite, type FaitsDroit, type Projet } from "../donnees/droit";

const TYPES = { PC: "Permis de construire", DP: "Déclaration préalable", PA: "Permis d'aménager", PD: "Permis de démolir" } as const;

export function BlocAutorisations({ faits, projet }: { faits: FaitsDroit; projet: Projet }) {
  const f = formalite(faits, projet);
  const s = faits.autorisations?.sitadel ?? [];
  const parType = (Object.keys(TYPES) as (keyof typeof TYPES)[]).map((t) => {
    const l = s.filter((x) => x.type_dau === t);
    return { t, nb: l.reduce((a, x) => a + x.nb, 0), annule: l.reduce((a, x) => a + x.nb_annule, 0), lgt: l.reduce((a, x) => a + x.nb_lgt, 0) };
  }).filter((x) => x.nb > 0);
  const annees = s.map((x) => x.annee);
  return (
    <details open>
      <summary>E. Autorisation à prévoir</summary>
      <p><strong>{f.titre}</strong></p>
      <ul>{f.regles.map((r) => <li key={r}>{r}</li>)}</ul>
      {f.abf && <p className="aide"><strong>Architecte des Bâtiments de France.</strong> {f.abf}</p>}
      <p className="aide">
        Sources :{" "}
        {f.sources.map((x, i) => <span key={x.url}>{i ? ", " : ""}<a href={x.url} target="_blank" rel="noopener noreferrer">{x.libelle}</a></span>)}.
        {f.articles.length > 0 && ` Code de l'urbanisme, articles ${f.articles.join(", ")}, cités par ces pages et non relus sur Légifrance.`}
      </p>
      <h4>Autorisations délivrées autour de la parcelle</h4>
      {parType.length ? (
        <>
          <table>
            <thead><tr><th scope="col">Type</th><th scope="col">Autorisations</th><th scope="col">dont annulées</th><th scope="col">Logements</th></tr></thead>
            <tbody>{parType.map((x) => <tr key={x.t}><td>{TYPES[x.t]}</td><td>{x.nb}</td><td>{x.annule}</td><td>{x.lgt}</td></tr>)}</tbody>
          </table>
          <p className="aide">
            Sitadel, carreaux de 200 m sur environ {faits.autorisations?.fenetre_m} m autour de la parcelle, de {Math.min(...annees)} à {Math.max(...annees)}.
            Données agrégées, sans nom ni adresse.
          </p>
        </>
      ) : <p className="aide">Aucune autorisation Sitadel trouvée autour de la parcelle sur les 5 dernières années.</p>}
    </details>
  );
}
