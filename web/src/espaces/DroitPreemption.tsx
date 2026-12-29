// Bloc C de la fiche parcelle : droit de préemption urbain simple, renforcé, et ZAD.
// Le DPU simple vient de la règle de la notice 5A (zones U et AU) ; DPUR et ZAD de l'atlas 5B numérisé.
import { lienPage, type FaitsDroit, type Preemption } from "../donnees/droit";
import { Pourquoi } from "../composants/Explication";
const METHODES = "https://github.com/MuhammadSAMBE/UrbaScope/blob/main/docs/methodes.md";

const NOMS = { dpu: "Droit de préemption urbain simple", dpur: "Droit de préemption urbain renforcé", zad: "Zone d'aménagement différé" };
const pct = (p: number) => `${(p * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %`;
const m = (v: number | null) => (v == null ? "?" : `${v.toLocaleString("fr-FR")} m`);

function detail(p: Preemption, type: "dpu" | "dpur" | "zad", statut: string, part: number, methode: string): string {
  if (type === "dpu" && methode === "zonage")
    return statut === "oui" ? "Parcelle en zone U ou AU : DPU de toutes les communes (notice 5A, page 3)."
      : `Parcelle en zone U ou AU sur ${pct(part)} seulement : à vérifier sur l'atlas.`;
  if (statut === "oui") return "Parcelle dans le périmètre numérisé de l'atlas 5B.";
  if (statut === "non") return "Parcelle à plus de 2,5 m du périmètre numérisé.";
  const hors = p.statuts.find((s) => s.type === type)?.couverture ?? 0;
  return hors < 0.99 ? "Planche de l'atlas non calée ou absente : périmètre non numérisé ici."
    : `Parcelle en limite de périmètre (${pct(part)} dedans) : à vérifier sur l'atlas.`;
}

export function BlocPreemption({ faits }: { faits: FaitsDroit }) {
  const p = faits.preemption;
  if (!p) return null;
  const delib = (t: "DPU" | "DPUR" | "ZAD") => p.deliberations.filter((d) => d.type === t);
  return (
    <details>
      <summary>C. Droit de préemption</summary>
      <Pourquoi source="méthodes d'UrbaScope, calage de l'atlas 5B" lien={METHODES}>
        L'atlas est une image calée sur le cadastre. L'écart maximal mesuré est de 2,51 m : au-delà de 2,5 m du périmètre, la parcelle est hors du droit.
      </Pourquoi>
      <table>
        <thead><tr><th scope="col">Droit</th><th scope="col">Parcelle</th></tr></thead>
        <tbody>
          {p.statuts.map((s) => (
            <tr key={s.type}>
              <td>{NOMS[s.type]}</td>
              <td><strong>{s.statut}</strong><br /><span className="aide">{detail(p, s.type, s.statut, s.part, s.methode)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      {(["DPU", "DPUR", "ZAD"] as const).map((t) => delib(t).length > 0 && (
        <p key={t} className="aide">
          {t} pour {t === "DPU" ? "toutes les communes ou " : ""}{faits.parcelle.commune} :{" "}
          {delib(t).map((d, i) => (
            <span key={i}>{i > 0 && " ; "}{d.secteur || "commune"}, délibération du {d.dates}{" "}
              (<a href={lienPage(p.notice_url, d.page) ?? p.notice_url} target="_blank" rel="noopener noreferrer">notice, page {d.page}</a>)</span>
          ))}.
        </p>
      ))}
      {!delib("ZAD").length && <p className="aide">Aucune ZAD citée par la notice 5A pour {faits.parcelle.commune}.</p>}
      <p className="aide">
        Atlas 5B :{" "}
        {p.planches.length ? p.planches.map((k, i) => (
          <span key={k.planche}>{i > 0 && " ; "}
            <a href={lienPage(p.atlas_url, k.page) ?? p.atlas_url} target="_blank" rel="noopener noreferrer">planche {k.planche}</a>
            {k.statut === "calée" ? `, calée (écart médian ${m(k.erreur_mediane_m)}, 90 % sous ${m(k.erreur_p90_m)})` : ", non calée"}
          </span>
        )) : "aucune planche sur la parcelle"}.
        {p.commune ? ` Commune numérisée sur ${pct(p.commune.part_calee)} de sa surface.` : ""}
      </p>
    </details>
  );
}
