import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { init, use, type ECharts } from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useMemo, useRef } from "react";

use([BarChart, LineChart, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

export interface SerieGraphe { nom: string; type: "bar" | "line"; couleur: string; points: [number, number | null][]; pointille?: boolean }

const fr = (n: number | null) => (n === null ? "" : n.toLocaleString("fr-FR", { maximumFractionDigits: 2 }));

/** Barres empilées et courbes sur un axe d'années. Un tableau masqué double le graphique pour les lecteurs d'écran. */
export function Graphe({ titre, unite, series, hauteur = 220 }: { titre: string; unite: string; series: SerieGraphe[]; hauteur?: number }) {
  const noeud = useRef<HTMLDivElement>(null);
  const graphe = useRef<ECharts | null>(null);
  const annees = useMemo(() => [...new Set(series.flatMap((s) => s.points.map((p) => p[0])))].sort((a, b) => a - b), [series]);

  useEffect(() => {
    if (!noeud.current) return;
    const g = init(noeud.current, undefined, { renderer: "svg" });
    graphe.current = g;
    const redim = new ResizeObserver(() => g.resize());
    redim.observe(noeud.current);
    return () => { redim.disconnect(); g.dispose(); };
  }, []);

  useEffect(() => {
    const sombre = document.documentElement.dataset.theme === "sombre";
    const texte = sombre ? "#e6e6e6" : "#333333";
    graphe.current?.setOption({
      animation: false,
      // Une ligne de légende pour trois séries environ : la grille descend d'autant.
      grid: { left: 44, right: 10, top: 14 + 20 * Math.ceil(series.length / 3), bottom: 24 },
      legend: { top: 0, textStyle: { color: texte, fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
      tooltip: { trigger: "axis", valueFormatter: (v: number | null) => (v === null ? "" : `${fr(v)} ${unite}`) },
      xAxis: { type: "category", data: annees.map(String), axisLabel: { color: texte } },
      yAxis: { type: "value", axisLabel: { color: texte, formatter: (v: number) => fr(v) } },
      series: series.map((s) => {
        const parAn = new Map(s.points);
        return {
          name: s.nom, type: s.type, stack: s.type === "bar" ? "total" : undefined, color: s.couleur,
          data: annees.map((a) => parAn.get(a) ?? null), connectNulls: false, symbolSize: 5,
          lineStyle: s.pointille ? { type: "dashed" } : undefined,
        };
      }),
    }, true);
  }, [series, annees, unite]);

  return (
    <figure className="courbe">
      <figcaption className="aide">{titre}, en {unite}</figcaption>
      <div ref={noeud} className="courbe-graphe" style={{ height: hauteur }} role="img" aria-label={`${titre}. Valeurs détaillées dans le tableau qui suit.`} />
      <table className="masque">
        <caption>{titre} ({unite})</caption>
        <thead><tr><th>Année</th>{series.map((s) => <th key={s.nom}>{s.nom}</th>)}</tr></thead>
        <tbody>
          {annees.map((a) => <tr key={a}><td>{a}</td>{series.map((s) => <td key={s.nom}>{fr(new Map(s.points).get(a) ?? null)}</td>)}</tr>)}
        </tbody>
      </table>
    </figure>
  );
}
