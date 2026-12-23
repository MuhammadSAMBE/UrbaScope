import { useEffect, useState } from "react";
import { sources, type Source } from "../donnees/acces";

const dateFr = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "date inconnue");

// Sources, licences et dates des couches affichées, toujours visibles sous la carte.
export function PiedCarte({ ids }: { ids: string[] }) {
  const [liste, setListe] = useState<Source[]>([]);
  useEffect(() => {
    sources().then((s) => setListe(s.filter((x) => ids.includes(x.source_id)))).catch(() => setListe([]));
  }, [ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!liste.length) return null;
  return (
    <div className="pied-carte">
      <strong>Sources :</strong>{" "}
      {liste.map((s, i) => (
        <span key={s.source_id}>
          {i > 0 && " ; "}
          <span title={s.producteur}>{s.nom}</span> ({s.licence}, téléchargé le {dateFr(s.date_telechargement)})
        </span>
      ))}
    </div>
  );
}
