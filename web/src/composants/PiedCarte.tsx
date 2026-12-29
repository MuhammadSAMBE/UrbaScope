import { useEffect, useState } from "react";
import { sources, type Source } from "../donnees/acces";

const dateFr = (d: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "date inconnue");

// Sources, licences et dates des couches affichées. Repliées sur une ligne pour ne pas masquer la carte.
export function PiedCarte({ ids }: { ids: string[] }) {
  const [liste, setListe] = useState<Source[]>([]);
  useEffect(() => {
    sources().then((s) => setListe(s.filter((x) => ids.includes(x.source_id)))).catch(() => setListe([]));
  }, [ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!liste.length) return null;
  return (
    <details className="pied-carte">
      <summary>Sources des couches ({liste.length})</summary>
      <ul>
        {liste.map((s) => (
          <li key={s.source_id}>
            {s.nom}, {s.producteur} ({s.licence}, téléchargé le {dateFr(s.date_telechargement)})
          </li>
        ))}
      </ul>
    </details>
  );
}
