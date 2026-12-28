import { BarChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { init, use, type ECharts } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";

use([BarChart, GridComponent, TooltipComponent, SVGRenderer]);

const fr = (n: number) => n.toLocaleString("fr-FR");

// Barres annuelles ; la barre choisie ressort, les autres restent pâles. Clic : choix de l'année.
export function Barres({ titre, unite, points, choisi, onChoix }: { titre: string; unite: string; points: [number, number][]; choisi: number | null; onChoix?: (x: number) => void }) {
  const noeud = useRef<HTMLDivElement>(null);
  const graphe = useRef<ECharts | null>(null);
  const rappel = useRef(onChoix);
  rappel.current = onChoix;

  useEffect(() => {
    if (!noeud.current) return;
    const g = init(noeud.current, undefined, { renderer: "svg" });
    g.on("click", (e) => rappel.current?.(Number(e.name)));
    graphe.current = g;
    const redim = new ResizeObserver(() => g.resize());
    redim.observe(noeud.current);
    return () => { redim.disconnect(); g.dispose(); };
  }, []);

  useEffect(() => {
    const texte = document.documentElement.dataset.theme === "sombre" ? "#e6e6e6" : "#333333";
    graphe.current?.setOption({
      animation: false,
      grid: { left: 48, right: 8, top: 16, bottom: 24 },
      tooltip: { trigger: "axis", valueFormatter: (v: number) => `${fr(v)} ${unite}` },
      xAxis: { type: "category", data: points.map((p) => p[0]), axisLabel: { color: texte, interval: 1 } },
      yAxis: { type: "value", axisLabel: { color: texte, formatter: (v: number) => fr(v) } },
      series: [{ type: "bar", data: points.map((p) => ({ value: p[1], itemStyle: { color: choisi === null || p[0] === choisi ? "#4477AA" : "#BBCCEE" } })) }],
    }, { notMerge: true });
  }, [points, choisi, unite]);

  return (
    <figure className="courbe">
      <div ref={noeud} className="courbe-graphe" role="img" aria-label={`${titre}. Valeurs détaillées dans le tableau qui suit.`} />
      <table className="masque">
        <caption>{titre}</caption>
        <thead><tr><th>Année</th><th>{unite}</th></tr></thead>
        <tbody>{points.map((p) => <tr key={p[0]}><td>{p[0]}</td><td>{fr(p[1])}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
