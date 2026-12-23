import { useEffect, useId, useRef, useState } from "react";
import { rechercher, type ResultatRecherche } from "../donnees/acces";

const TYPES: Record<ResultatRecherche["type"], string> = { parcelle: "Parcelle", commune: "Commune", adresse: "Adresse" };

// Champ de recherche accessible au clavier (motif « combobox » de l'ARIA).
export function Recherche({ onChoix }: { onChoix: (r: ResultatRecherche) => void }) {
  const [q, setQ] = useState("");
  const [resultats, setResultats] = useState<ResultatRecherche[]>([]);
  const [actif, setActif] = useState(-1);
  const [etat, setEtat] = useState<"repos" | "charge" | "vide" | "erreur">("repos");
  const id = useId();
  const minuterie = useRef<number>(undefined);

  useEffect(() => {
    window.clearTimeout(minuterie.current);
    if (q.trim().length < 2) {
      setResultats([]);
      setEtat("repos");
      return;
    }
    // Attente de 250 ms : évite une requête par touche frappée.
    minuterie.current = window.setTimeout(() => {
      setEtat("charge");
      rechercher(q.trim())
        .then((r) => {
          setResultats(r);
          setActif(-1);
          setEtat(r.length ? "repos" : "vide");
        })
        .catch(() => setEtat("erreur"));
    }, 250);
  }, [q]);

  const choisir = (r: ResultatRecherche) => {
    onChoix(r);
    setResultats([]);
    setQ(r.libelle);
  };

  return (
    <div className="recherche">
      <label htmlFor={id}>Adresse, commune ou référence cadastrale</label>
      <input
        id={id}
        type="search"
        role="combobox"
        aria-expanded={resultats.length > 0}
        aria-controls={`${id}-liste`}
        aria-activedescendant={actif >= 0 ? `${id}-${actif}` : undefined}
        placeholder="ex. 1 place de Verdun Grenoble, Meylan AB 12"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setActif((a) => Math.min(resultats.length - 1, a + 1));
          else if (e.key === "ArrowUp") setActif((a) => Math.max(0, a - 1));
          else if (e.key === "Enter" && resultats.length) choisir(resultats[Math.max(0, actif)]);
          else if (e.key === "Escape") setResultats([]);
        }}
      />
      {etat === "charge" && <p className="aide" role="status">Recherche…</p>}
      {etat === "vide" && <p className="aide" role="status">Aucun résultat dans les 49 communes.</p>}
      {etat === "erreur" && <p className="aide erreur" role="alert">Le service de recherche ne répond pas.</p>}
      {resultats.length > 0 && (
        <ul id={`${id}-liste`} role="listbox" className="resultats">
          {resultats.map((r, i) => (
            <li key={`${r.type}-${r.code}`} id={`${id}-${i}`} role="option" aria-selected={i === actif} onMouseDown={() => choisir(r)}>
              <span className="type">{TYPES[r.type]}</span> {r.libelle}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
