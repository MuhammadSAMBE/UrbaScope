// En tête d'espace : la question traitée et à qui elle sert. « Pourquoi ? » : la raison d'un seuil et sa source.
import type { ReactNode } from "react";

export function Question({ question, pour }: { question: string; pour: string }) {
  return (
    <p className="question">
      <strong>{question}</strong>
      <br />
      <span className="aide">Pour : {pour}.</span>
    </p>
  );
}

export function Pourquoi({ children, source, lien }: { children: ReactNode; source: string; lien?: string }) {
  return (
    <details className="pourquoi">
      <summary>Pourquoi ?</summary>
      <p>
        {children} Source : {lien ? <a href={lien} target="_blank" rel="noopener noreferrer">{source}</a> : source}.
      </p>
    </details>
  );
}
