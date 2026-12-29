// Bloc B de la fiche parcelle : servitudes d'utilité publique publiées, et catégories sans données.
import { lienPage, lienServitude, regrouperServitudes, type FaitsDroit } from "../donnees/droit";

const pct = (p: number) => `${(p * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %`;
const dateFr = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "date non publiée");

export function BlocServitudes({ faits }: { faits: FaitsDroit }) {
  const sup = faits.servitudes;
  if (!sup) return null;
  const reelles = sup.touchees.filter((s) => !s.geometrie_fictive);
  const fictives = sup.touchees.filter((s) => s.geometrie_fictive);
  const spr = reelles.some((s) => s.categorie === "AC4" && s.part >= 0.99);
  return (
    <details>
      <summary>B. Servitudes d'utilité publique</summary>
      {!reelles.length && <p>Aucune servitude trouvée dans les données publiées.</p>}
      {reelles.length > 0 && (
        <ul className="servitudes">
          {regrouperServitudes(reelles).map(({ objet: s, nombre, objets }, i) => {
            const acte = s.actes[0];
            const lien = lienServitude(s, sup.liste_url);
            return (
              <li key={s.categorie + i}>
                <strong>{s.categorie}</strong> {nombre > 1 ? s.typeass ?? s.titre : s.nom}{s.protection ? `, site ${s.protection}` : ""},{" "}
                {nombre > 1 ? `${nombre} périmètres : ${objets.map((o) => pct(o.part)).join(" ; ")} de la parcelle` : `${pct(s.part)} de la parcelle`}
                <br />
                <span className="aide">
                  {s.resume ?? s.titre}
                  {s.categorie === "AC1" && s.typeass === "Périmètre des abords" && spr ? " Parcelle dans le SPR : le périmètre des abords ne s'applique pas." : ""}
                  <br />
                  Gestionnaire : {s.gestionnaire ?? "non publié"}.{" "}
                  {acte ? <>Acte : {acte.url ? <a href={acte.url} target="_blank" rel="noopener noreferrer">{acte.type ?? "acte"}</a> : acte.type}
                    {acte.decision ? `, ${acte.decision.toLowerCase()}` : ""} du {dateFr(acte.date)}{s.actes.length > 1 ? ` (${s.actes.length} actes)` : ""}.</> : "Acte non publié."}{" "}
                  {lien && <a href={lien} target="_blank" rel="noopener noreferrer">Source du résumé</a>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {regrouperServitudes(fictives).map(({ objet: s }, i) => (
        <p key={`f${i}`} className="aide">
          {s.categorie} {s.titre} : périmètre publié sous une géométrie fictive, la donnée ne dit pas si la parcelle est touchée.
        </p>
      ))}
      {sup.absentes.length > 0 && (
        <>
          <p className="aide">
            Catégories citées pour {faits.parcelle.commune} par l'annexe 1A1 du PLUi, sans périmètre dans les données publiées.
            Vérifier sur les plans des servitudes (annexe 1B) :
          </p>
          <ul className="aide">
            {sup.absentes.map((a) => (
              <li key={a.code}>
                <a href={lienPage(sup.liste_url, a.page) ?? sup.liste_url} target="_blank" rel="noopener noreferrer">{a.code}</a> {a.titre}
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
