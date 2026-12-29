// Bloc D de la fiche parcelle : plans de prévention, argiles, sols pollués, séisme, radon, taxe d'aménagement.
import { Pourquoi } from "../composants/Explication";
import { exempleTaxe, type FaitsDroit } from "../donnees/droit";

const pct = (p: number) => `${(p * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %`;
const euros = (v: number) => `${v.toLocaleString("fr-FR")} €`;
const taux = (v: number | null) => (v == null ? "?" : `${v.toLocaleString("fr-FR")} %`);
const dateFr = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "date inconnue");
const ARGILE = { 1: "faible", 2: "moyenne", 3: "forte" } as const;
const ORIGINE = { parcelle: "taux de la parcelle", section: "taux de la section cadastrale", commune: "taux de la commune" } as const;

export function BlocRisques({ faits }: { faits: FaitsDroit }) {
  const r = faits.risques;
  if (!r) return null;
  const enveloppes = (faits.servitudes?.touchees ?? []).filter((s) => (s.categorie === "PM1" || s.categorie === "PM3") && !s.geometrie_fictive);
  const pprn = r.ppr.filter((p) => p.famille === "PPRN");
  const plans = [...new Set((r.pprn ?? []).map((z) => z.id_gaspar))].map((id) => {
    const zones = (r.pprn ?? []).filter((z) => z.id_gaspar === id && z.present);
    return { ...zones[0], zones };
  }).filter((p) => p.zones.length);
  const argile = r.argile.filter((a) => a.part >= 0.05);
  const ex = exempleTaxe(r);
  return (
    <details>
      <summary>D. Risques et taxe d'aménagement</summary>
      <h4>Plans de prévention des risques</h4>
      <ul className="aide">
        {pprn.map((p) => (
          <li key={p.id_gaspar}>
            {p.libelle} ({p.modele}, mis à jour le {dateFr(p.date_modification)}).
          </li>
        ))}
        {!pprn.length && <li>Aucun PPRN connu de Géorisques pour {faits.parcelle.commune}.</li>}
      </ul>
      <p className="aide">
        Enveloppes de plan sur la parcelle (servitudes PM1 et PM3) :{" "}
        {enveloppes.length ? enveloppes.map((s) => `${s.nom} (${pct(s.part)})`).join(", ") : "aucune trouvée dans les données publiées"}.
      </p>
      {plans.map((p) => (
        <p key={p.id_gaspar} className="aide">
          <strong>{p.libelle}</strong> : {p.zones.map((z) => `${z.typereg === "00" ? "hors zone réglementée" : `zone ${z.codes}`} ${z.part >= 0.01 ? `(${pct(z.part)})` : `à moins de ${p.tolerance_m.toLocaleString("fr-FR")} m`}`).join(", ")}.
          {" "}{p.zonage}. Limite lue à {p.tolerance_m.toLocaleString("fr-FR")} m près.{" "}
          <a href={p.reglement} target="_blank" rel="noopener noreferrer">Règlement</a>.
        </p>
      ))}
      {plans.length > 0 && (
        <>
          <p className="aide">Zonage vectoriel publié par la DDT de l'Isère, contrôlé par UrbaScope contre les plans PDF. Seul le plan approuvé fait foi.</p>
          <Pourquoi source="méthodes d'UrbaScope, zonage des PPRN" lien="https://github.com/MuhammadSAMBE/UrbaScope/blob/main/docs/methodes.md">
            La tolérance vaut un demi-millimètre sur le plan opposable. Une limite tracée à moins de cette distance de la parcelle peut la traverser : l'avis reste « à vérifier ».
          </Pourquoi>
        </>
      )}
      {pprn.length > 0 && plans.length === 0 && (
        <p className="aide">
          Le zonage réglementaire de ces PPRN n'est pas chargé pour cette commune : seul le règlement du plan dit si l'on peut construire.
          Voir les <a href={r.annexes_url} target="_blank" rel="noopener noreferrer">annexes 1D et 1E du PLUi</a>.
        </p>
      )}
      {r.pprt.length > 0 && (
        <ul className="aide">
          {r.pprt.map((z, i) => (
            <li key={i}>PPRT, {z.nom} : {pct(z.part)} de la parcelle.{" "}
              {z.urlfic && <a href={z.urlfic} target="_blank" rel="noopener noreferrer">Règlement</a>}</li>
          ))}
        </ul>
      )}
      <h4>Autres risques</h4>
      <ul className="aide">
        <li>Retrait-gonflement des argiles : {argile.length ? argile.map((a) => `exposition ${ARGILE[a.classe]} sur ${pct(a.part)}`).join(", ") : "parcelle hors des zones exposées cartographiées"}.</li>
        <li>Secteur d'information sur les sols : {r.sis.length ? [...new Set(r.sis.map((s) => `${s.nom ?? s.id_inventaire} (${pct(s.part)})`))].join(", ") : "aucun trouvé dans les données publiées"}.</li>
        <li>Zone de sismicité de la commune : {r.commune?.sismicite ?? "non trouvée"}.</li>
        <li>Potentiel radon de la commune : {r.commune?.radon_classe ? `catégorie ${r.commune.radon_classe}` : "non trouvé"}.</li>
      </ul>
      <h4>Taxe d'aménagement</h4>
      {r.taxe ? (
        <>
          <p className="aide">
            Part intercommunale : {taux(r.taxe.taux_communal)} ({r.taxe.origine ? ORIGINE[r.taxe.origine] : "origine inconnue"}, depuis le {dateFr(r.taxe.date_effet)}).
            Part départementale : {taux(r.taxe.taux_departemental)} (depuis le {dateFr(r.taxe.date_effet_departement)}).
          </p>
          {ex && (
            <p className="aide">
              Exemple : maison de 120 m² en résidence principale. Valeur {r.valeur_forfaitaire.annee} : {euros(r.valeur_forfaitaire.euros_m2)} par m²,
              abattement de 50 % sur les 100 premiers m². Base {euros(ex.base)}. Part intercommunale {euros(ex.communal)},
              part départementale {euros(ex.departemental)}, total {euros(ex.communal + ex.departemental)}.
              Calcul limité à la surface de la maison.{" "}
              <a href={r.valeur_forfaitaire.source} target="_blank" rel="noopener noreferrer">Source</a>.
            </p>
          )}
        </>
      ) : <p className="aide">Taux non trouvé.</p>}
    </details>
  );
}
