// Frise des versions du PLUi. Chaque point est placé à sa date ; plein si le zonage change, creux sinon.
// Un clic sur un point choisit le passage depuis la version précédente ; les deux listes choisissent deux dates quelconques.
import { dateCourte, type Version } from "../donnees/memoire";

const jours = (v: string) => Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8)) / 864e5;

export function libelleVersion(v: Version): string {
  const noms = (v.procedures ?? []).map((p) => p.procedure.replace(/ du \d.*$/, "")).join(", ");
  return `${dateCourte(v.version)}${noms ? `, ${noms}` : ""}`;
}

export function Frise({ versions, avant, apres, onChoix, compacte = false }: {
  versions: Version[]; avant: string; apres: string; onChoix: (avant: string, apres: string) => void; compacte?: boolean;
}) {
  if (!versions.length) return null;
  const debut = jours(versions[0].version);
  const duree = jours(versions[versions.length - 1].version) - debut || 1;
  const x = (v: string) => 3 + ((jours(v) - debut) / duree) * 94;
  const annees = Array.from({ length: +versions[versions.length - 1].version.slice(0, 4) - +versions[0].version.slice(0, 4) + 1 },
    (_, i) => +versions[0].version.slice(0, 4) + i).filter((a) => a > +versions[0].version.slice(0, 4));
  const dedans = (v: string) => v > avant && v <= apres;

  return (
    <div className={`frise-plui ${compacte ? "frise-compacte" : ""}`}>
      <div className="frise-axe" role="group" aria-label="Versions du PLUi depuis 2020">
        <div className="frise-periode" style={{ left: `${x(avant)}%`, width: `${x(apres) - x(avant)}%` }} />
        {annees.map((a) => (
          <span key={a} className="frise-annee" style={{ left: `${x(`${a}0101`)}%` }} aria-hidden="true">{a}</span>
        ))}
        {versions.map((v) => {
          const change = (v.surface_ha_precedente ?? 0) > 0;
          const titre = `${libelleVersion(v)}. ${v.precedente === null ? "Première version déposée."
            : change ? `${v.surface_ha_precedente?.toLocaleString("fr-FR")} ha de zonage changés depuis la version précédente.` : "Zonage inchangé depuis la version précédente."}`;
          return (
            <button key={v.version} type="button" title={titre} aria-label={titre}
              className={`frise-point ${change ? "change" : "inchange"} ${v.version === avant || v.version === apres ? "borne" : ""} ${dedans(v.version) ? "dedans" : ""}`}
              style={{ left: `${x(v.version)}%` }}
              aria-pressed={v.version === apres && v.precedente === avant}
              onClick={() => onChoix(v.precedente ?? v.version, v.precedente ? v.version : versions[versions.length - 1].version)} />
          );
        })}
      </div>
      {!compacte && (
        <div className="frise-choix">
          <label>Avant
            <select value={avant} onChange={(e) => onChoix(e.target.value, e.target.value < apres ? apres : versions[versions.length - 1].version)}>
              {versions.slice(0, -1).map((v) => <option key={v.version} value={v.version}>{libelleVersion(v)}</option>)}
            </select>
          </label>
          <label>Après
            <select value={apres} onChange={(e) => onChoix(e.target.value > avant ? avant : versions[0].version, e.target.value)}>
              {versions.slice(1).map((v) => <option key={v.version} value={v.version}>{libelleVersion(v)}</option>)}
            </select>
          </label>
        </div>
      )}
      <p className="aide frise-legende">
        <span className="frise-point change statique" aria-hidden="true" /> zonage changé
        <span className="frise-point inchange statique" aria-hidden="true" /> zonage inchangé
      </p>
    </div>
  );
}
