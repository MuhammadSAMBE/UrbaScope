import type { GeoJSONSource } from "maplibre-gl";
import { useEffect, useState } from "react";
import { useCarte } from "../carte/Carte";
import { LIBELLES_TYPEZONE } from "../carte/couleurs";
import { fiche as lireFiche, type Fiche } from "../donnees/acces";
import { exporterFichePdf } from "../export/pdf";

const GEOM = { s: "surfacique", l: "linéaire", p: "ponctuelle" } as const;
const ha = (m2: number) => (m2 >= 10000 ? `${(m2 / 10000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} ha` : `${m2.toLocaleString("fr-FR")} m²`);
const pct = (p: number) => `${(p * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
const dateCnig = (d: string | null | undefined) => (d && /^\d{8}$/.test(d) ? `${d.slice(6)}/${d.slice(4, 6)}/${d.slice(0, 4)}` : "non renseignée");

export function FicheParcelle({ idu, onFermer }: { idu: string; onFermer: () => void }) {
  const carte = useCarte();
  const [f, setF] = useState<Fiche | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    setF(null);
    setErreur(null);
    lireFiche(idu).then(setF).catch((e: Error) => setErreur(e.message));
  }, [idu]);

  // Contour de la parcelle choisie, visible même sous le zoom des tuiles de parcelles.
  useEffect(() => {
    if (!carte || !f?.parcelle.geometrie) return;
    const donnees = { type: "Feature" as const, properties: {}, geometry: f.parcelle.geometrie };
    const src = carte.getSource("selection") as GeoJSONSource | undefined;
    if (src) src.setData(donnees);
    else {
      carte.addSource("selection", { type: "geojson", data: donnees });
      carte.addLayer({ id: "selection-contour", type: "line", source: "selection", paint: { "line-color": "#FFD400", "line-width": 4 } });
    }
    return () => {
      (carte.getSource("selection") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: [] });
    };
  }, [carte, f]);

  if (erreur) return <section className="fiche" aria-live="polite"><p className="erreur" role="alert">{erreur}</p><button type="button" onClick={onFermer}>Fermer</button></section>;
  if (!f) return <section className="fiche" aria-busy="true"><p role="status">Chargement de la fiche…</p></section>;

  const p = f.parcelle;
  const parFamille = new Map<string, typeof f.prescriptions>();
  for (const x of f.prescriptions) {
    const cle = `${x.typepsc}-${x.stypepsc} ${x.libelle_cnig}`;
    parFamille.set(cle, [...(parFamille.get(cle) ?? []), x]);
  }

  return (
    <section className="fiche" aria-labelledby="titre-fiche">
      <div className="fiche-entete">
        <h2 id="titre-fiche">Parcelle {p.section} {p.numero}, {p.commune}</h2>
        <button type="button" onClick={onFermer} aria-label="Fermer la fiche">Fermer</button>
      </div>
      <p className="mention" role="note">{f.mention}</p>
      <dl className="grille">
        <dt>Référence</dt><dd>{p.idu}</dd>
        <dt>Contenance cadastrale</dt><dd>{p.contenance != null ? `${p.contenance.toLocaleString("fr-FR")} m²` : "non renseignée"}</dd>
        <dt>Surface calculée</dt><dd>{ha(p.surface_sig_m2)} (Lambert 93)</dd>
        {f.document && <><dt>Document</dt><dd>PLUi approuvé le {dateCnig(f.document.datappro)}, procédure {f.document.nomproc ?? "?"}</dd></>}
      </dl>

      <h3>Zonage</h3>
      {f.zones.length === 0 ? <p>Aucune zone du PLUi sur cette parcelle.</p> : (
        <table>
          <caption className="masque">Part de la parcelle dans chaque zone</caption>
          <thead><tr><th scope="col">Zone</th><th scope="col">Type</th><th scope="col">Part</th><th scope="col">Règlement</th></tr></thead>
          <tbody>
            {f.zones.map((z) => (
              <tr key={z.libelle + z.part}>
                <td><strong>{z.libelle}</strong>{z.libelong ? ` : ${z.libelong}` : ""}</td>
                <td>{LIBELLES_TYPEZONE[z.typezone] ?? z.typezone}</td>
                <td><span className="barre" style={{ width: `${Math.round(z.part * 60)}px` }} aria-hidden="true" />{pct(z.part)}</td>
                <td>{z.urlfic ? <a href={z.urlfic} target="_blank" rel="noopener noreferrer">Règlement de zone (PDF)</a> : "non fourni"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3>Prescriptions ({f.prescriptions.length})</h3>
      {f.prescriptions.length === 0 ? <p>Aucune prescription.</p> : (
        <ul className="prescriptions">
          {[...parFamille.entries()].map(([cle, liste]) => (
            <li key={cle}>
              <strong>{cle}</strong>
              <ul>
                {liste.map((x, i) => (
                  <li key={i}>
                    {x.libelle}
                    {x.txt ? ` (${x.txt})` : ""}, {GEOM[x.geom_type]}
                    {x.surface_m2 != null ? `, ${ha(x.surface_m2)} sur la parcelle` : ""}
                    {x.urlfic && <> : <a href={x.urlfic} target="_blank" rel="noopener noreferrer">pièce écrite</a></>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      <h3>Servitudes d'utilité publique ({f.servitudes.length})</h3>
      {f.servitudes.length === 0 ? <p>Aucune servitude publiée sur le GPU pour cette parcelle.</p> : (
        <ul>
          {f.servitudes.map((s, i) => (
            <li key={i}><strong>{s.categorie}</strong> : {s.nomsuplitt || "sans libellé"}{s.typeass ? ` (${s.typeass})` : ""}</li>
          ))}
        </ul>
      )}

      <div className="actions">
        <button type="button" onClick={() => carte && exporterFichePdf(f, carte)}>Exporter la fiche en PDF</button>
        <button type="button" onClick={() => navigator.clipboard.writeText(location.href).then(() => setCopie(true))}>
          {copie ? "Lien copié" : "Copier le lien de cette vue"}
        </button>
      </div>
      <p className="aide">
        Sources : {f.sources.map((s) => `${s.nom} (${s.licence})`).join(", ")}. La présence de servitudes dépend de leur publication sur le Géoportail de l'Urbanisme.
      </p>
    </section>
  );
}
