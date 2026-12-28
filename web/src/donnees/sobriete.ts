// Sobriété foncière : consommation d'espaces du Cerema, trajectoire indicative, recensement. API ou fichiers de la démo.
import { API, DEMO, MODE } from "../config";

export type Usage = "habitat" | "activite" | "mixte" | "route" | "fer" | "inconnu";
export const USAGES: { id: Usage; libelle: string }[] = [
  { id: "habitat", libelle: "Habitat" },
  { id: "activite", libelle: "Activité" },
  { id: "mixte", libelle: "Mixte" },
  { id: "route", libelle: "Infrastructures routières" },
  { id: "fer", libelle: "Infrastructures ferroviaires" },
  { id: "inconnu", libelle: "Destination inconnue" },
];

export interface BilanCommune {
  insee: string; nom: string; surface_commune_ha: number;
  ref_2011_2021_ha: number; conso_2021_2025_ha: number; enveloppe_ha: number; garantie_1ha: boolean; part_enveloppe_pct: number;
  ref_pour_100ha: number; conso_2012_2023_ha: number;
  pop_2012: number | null; pop_2023: number | null; logements_2012: number | null; logements_2023: number | null;
  vacants_2012: number | null; vacants_2023: number | null; m2_habitat_par_logement: number | null; logements_autorises_2021_2024: number;
}
export interface BilanMetropole extends Omit<BilanCommune, "insee" | "nom" | "garantie_1ha" | "ref_pour_100ha" | "m2_habitat_par_logement"> {
  somme_enveloppes_communales_ha: number; communes_au_dela: number;
}
export interface Communes { methode: string; communes: BilanCommune[]; metropole: BilanMetropole }
export interface Flux { annee: number; usage: Usage; surface_ha: number }
export interface Texte { texte: string; contenu: string; statut: string; lien: string }
export interface Textes { verifie_le: string; methode: string; textes: Texte[] }

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status === 404 ? "Aucune donnée pour cette demande." : `Erreur ${r.status} du service.`);
  return r.json() as Promise<T>;
}
const memo = new Map<string, Promise<unknown>>();
function enCache<T>(url: string): Promise<T> {
  if (!memo.has(url)) memo.set(url, json<T>(url).catch((e) => { memo.delete(url); throw e; }));
  return memo.get(url) as Promise<T>;
}
const D = `${DEMO}/sobriete`;

export const communesConso = () => enCache<Communes>(MODE === "demo" ? `${D}/communes.json` : `${API}/sobriete/communes`);
export const textes = () => enCache<Textes>(MODE === "demo" ? `${D}/textes.json` : `${API}/sobriete/textes`);

// La démo garde tous les flux par commune (4 116 lignes) et somme dans le navigateur.
export async function flux(insee: string | null): Promise<Flux[]> {
  if (MODE !== "demo") {
    const q = insee ? `?insee=${insee}` : "";
    return (await enCache<{ flux: Flux[] }>(`${API}/sobriete/annuel${q}`)).flux;
  }
  const tous = await enCache<(Flux & { insee: string })[]>(`${D}/flux.json`);
  return sommer(tous.filter((f) => !insee || f.insee === insee));
}

export function sommer(lignes: Flux[]): Flux[] {
  const t = new Map<string, Flux>();
  for (const l of lignes) {
    const cle = `${l.annee}|${l.usage}`;
    const e = t.get(cle) ?? { annee: l.annee, usage: l.usage, surface_ha: 0 };
    e.surface_ha += l.surface_ha;
    t.set(cle, e);
  }
  return [...t.values()].map((f) => ({ ...f, surface_ha: Math.round(f.surface_ha * 1000) / 1000 })).sort((a, b) => a.annee - b.annee || a.usage.localeCompare(b.usage));
}

// Classes de la carte : 40 % correspond au rythme régulier après 4 ans sur 10 (2021 à 2025).
export const CLASSES_ENVELOPPE = [
  { max: 40, couleur: "#FEE391", libelle: "moins de 40 % : sous le rythme régulier" },
  { max: 70, couleur: "#FB9A29", libelle: "40 à 70 %" },
  { max: 100, couleur: "#CC4C02", libelle: "70 à 100 %" },
  { max: Infinity, couleur: "#662506", libelle: "100 % ou plus : enveloppe dépassée" },
];
export const classeEnveloppe = (pct: number) => CLASSES_ENVELOPPE.findIndex((c) => pct < c.max);

/** Consommation cumulée de 2021 à l'année donnée, et budget régulier (un dixième de l'enveloppe par an). */
export function trajectoire(lignes: Flux[], enveloppe: number): { annee: number; cumul: number | null; reguliere: number }[] {
  const parAn = new Map<number, number>();
  for (const l of lignes) if (l.annee >= 2021) parAn.set(l.annee, (parAn.get(l.annee) ?? 0) + l.surface_ha);
  let cumul = 0;
  return Array.from({ length: 11 }, (_, i) => 2021 + i).map((a) => {
    // Le point de l'année a est la situation au 1er janvier a : les flux des années antérieures.
    if (a > 2021 && parAn.has(a - 1)) cumul += parAn.get(a - 1) ?? 0;
    const connu = a === 2021 || parAn.has(a - 1);
    return { annee: a, cumul: connu ? Math.round(cumul * 100) / 100 : null, reguliere: Math.round((enveloppe * (a - 2021)) / 10 * 100) / 100 };
  });
}
