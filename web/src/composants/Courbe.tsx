import { LineChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { init, use, type ECharts } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

// Import partiel d'ECharts : seuls la courbe et le rendu SVG entrent dans le paquet.
use([LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

// Paul Tol « bright » : bleu et pourpre distincts pour les daltoniens.
const COULEURS = ["#4477AA", "#AA3377", "#228833"];

export interface Serie { nom: string; points: [number, number, number][] }

const fr = (n: number) => n.toLocaleString("fr-FR");

export function Courbe({ titre, unite, series }: { titre: string; unite: string; series: Serie[] }) {
  const noeud = useRef<HTMLDivElement>(null);
  const graphe = useRef<ECharts | null>(null);

  useEffect(() => {
    if (!noeud.current) return;
    const g = init(noeud.current, undefined, { renderer: "svg" });
    graphe.current = g;
    const redim = new ResizeObserver(() => g.resize());
    redim.observe(noeud.current);
    return () => {
      redim.disconnect();
      g.dispose();
    };
  }, []);

  useEffect(() => {
    const sombre = document.documentElement.dataset.theme === "sombre";
    const texte = sombre ? "#e6e6e6" : "#333333";
    graphe.current?.setOption({
      animation: false,
      color: COULEURS,
      grid: { left: 52, right: 12, top: 30, bottom: 28 },
      legend: { top: 0, textStyle: { color: texte } },
      tooltip: {
        trigger: "axis",
        valueFormatter: (v: number) => `${fr(v)} ${unite}`,
      },
      xAxis: { type: "category", data: [2021, 2022, 2023, 2024, 2025], axisLabel: { color: texte } },
      // Axe des prix sans zéro forcé : l'écart entre années est l'objet du graphique.
      yAxis: { type: "value", scale: true, name: unite, nameTextStyle: { color: texte }, axisLabel: { color: texte, formatter: (v: number) => fr(v) } },
      series: series.map((s) => ({
        name: s.nom, type: "line", connectNulls: false, symbolSize: 7,
        data: [2021, 2022, 2023, 2024, 2025].map((a) => s.points.find((p) => p[0] === a)?.[1] ?? null),
      })),
    }, { notMerge: true });
  }, [series, unite]);

  return (
    <figure className="courbe">
      <div ref={noeud} className="courbe-graphe" role="img" aria-label={`${titre}, ${unite}. Valeurs détaillées dans le tableau qui suit.`} />
      <figcaption className="masque">{titre}</figcaption>
      <table className="masque">
        <caption>{titre}, {unite}</caption>
        <thead><tr><th>Série</th><th>Année</th><th>Médiane</th><th>Ventes</th></tr></thead>
        <tbody>
          {series.flatMap((s) => s.points.map((p) => <tr key={`${s.nom}${p[0]}`}><td>{s.nom}</td><td>{p[0]}</td><td>{fr(p[1])}</td><td>{fr(p[2])}</td></tr>))}
        </tbody>
      </table>
    </figure>
  );
}
