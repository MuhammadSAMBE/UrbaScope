// Données foncières : API en mode complet, fichiers précalculés en démo.
import type { Polygon } from "geojson";
import type { FilterSpecification } from "maplibre-gl";
import { API, DEMO, MODE } from "../config";

export type Typologie = "appartement_ancien" | "appartement_neuf" | "maison" | "terrain_a_batir";
export const TYPOLOGIES: Typologie[] = ["appartement_ancien", "appartement_neuf", "maison", "terrain_a_batir"];
export const LIBELLE_TYPOLOGIE: Record<Typologie, string> = {
  appartement_ancien: "Appartements anciens",
  appartement_neuf: "Appartements neufs (VEFA)",
  maison: "Maisons",
  terrain_a_batir: "Terrains à bâtir",
};
export type Niveau = "metropole" | "commune" | "typezone" | "zone";
export type Zone = "U" | "AUc" | "AUs";
export const ZONES: Zone[] = ["U", "AUc", "AUs"];
export type Critere =
  | "parc" | "equipement" | "parking" | "cimetiere" | "inconstructible" | "emplacement_reserve"
  | "oap" | "paysage" | "risque" | "patrimoine" | "pente_inconnue" | "entoure";

export interface GroupePrix { niveau: Niveau; code: string; libelle: string; typologie: Typologie; annee: number | null; nb: number; prix_m2_median: number; surface_mediane: number | null }
export interface Hypothese { defaut: number | string[]; unite?: string; justification: string; source: string }
export interface Hypotheses { hypotheses: Record<"surface_min" | "bati_max" | "pente_max" | "largeur_min" | "zones", Hypothese>; exclusions_defaut: Critere[]; criteres: Record<Critere, string> }
export interface BilanDvf { motifs: { typologie: string; motif: string; nb: number }[]; periode: { debut: string; fin: string; retenues: number } }
export interface Parametres { surface_min: number; bati_max: number; pente_max: number; largeur_min: number; zones: Zone[]; exclure: Critere[] }
export interface Vigilance { oap: number; paysage: number; risque: number; patrimoine: number; emplacement_reserve: number; pente_inconnue: number; entoure: number }
export interface Potentiel { total: { nb: number; surface_ha: number }; communes: { insee: string; nom: string | null; nb: number; surface_ha: number }[]; vigilance: Vigilance }
export interface ResultatSecteur {
  nom: string; surface_ha: number;
  zonage: { typezone: string; surface_m2: number }[] | null;
  bati: { nb: number; emprise_m2: number | null; hauteur_mediane: number | null } | null;
  potentiel: { nb: number; surface_ha: number };
  prix: { typologie: Typologie; nb: number; prix_m2_median: number }[] | null;
}

export const PARAMETRES_DEFAUT: Parametres = {
  surface_min: 400, bati_max: 5, pente_max: 20, largeur_min: 10, zones: ["U", "AUc"],
  exclure: ["parc", "equipement", "parking", "cimetiere", "inconstructible", "emplacement_reserve", "entoure"],
};

// Libellés d'emprise BD TOPO, identiques à ceux de etl/python/foncier.py et de l'API.
const EMPRISE: Partial<Record<Critere, string>> = { parc: "parc ou espace public", equipement: "équipement", parking: "parking", cimetiere: "cimetière" };
const DRAPEAUX: Critere[] = ["emplacement_reserve", "oap", "paysage", "risque", "patrimoine", "pente_inconnue", "entoure"];

// Parcelle candidate, telle que décrite par les tuiles et par le fichier de la démo.
export interface Candidat {
  surface_m2: number; bati_pct: number; pente_pct: number; pente_inconnue: boolean; largeur_m: number; entoure: boolean; typezone: string; emprise: string;
  inconstructible_pct: number; emplacement_reserve: boolean; oap: boolean; paysage: boolean; risque: boolean; patrimoine: boolean;
}

// Même règle que filtre_potentiel dans api/routes/foncier.py : un test compare les deux.
export function retenue(c: Candidat, p: Parametres): boolean {
  if (c.surface_m2 < p.surface_min || c.bati_pct > p.bati_max || c.largeur_m < p.largeur_min || !p.zones.includes(c.typezone as Zone)) return false;
  if (p.pente_max < 100 && !c.pente_inconnue && c.pente_pct > p.pente_max) return false;
  for (const critere of p.exclure) {
    const emprise = EMPRISE[critere];
    if (emprise && c.emprise === emprise) return false;
    if (critere === "inconstructible" && c.inconstructible_pct >= 50) return false;
    if (DRAPEAUX.includes(critere) && c[critere as keyof Candidat]) return false;
  }
  return true;
}

// Filtre MapLibre équivalent. to-boolean lit les drapeaux en booléen (Martin) comme en entier (PMTiles).
export function expressionFiltre(p: Parametres): FilterSpecification {
  const f: unknown[] = [
    "all",
    [">=", ["get", "surface_m2"], p.surface_min],
    ["<=", ["get", "bati_pct"], p.bati_max],
    ["in", ["get", "typezone"], ["literal", p.zones]],
    [">=", ["get", "largeur_m"], p.largeur_min],
  ];
  if (p.pente_max < 100) f.push(["any", ["to-boolean", ["get", "pente_inconnue"]], ["<=", ["get", "pente_pct"], p.pente_max]]);
  for (const critere of p.exclure) {
    const emprise = EMPRISE[critere];
    if (emprise) f.push(["!=", ["get", "emprise"], emprise]);
    if (critere === "inconstructible") f.push(["<", ["get", "inconstructible_pct"], 50]);
    if (DRAPEAUX.includes(critere)) f.push(["!", ["to-boolean", ["get", critere]]]);
  }
  return f as FilterSpecification;
}

export function versRequete(p: Parametres): URLSearchParams {
  const q = new URLSearchParams({ surface_min: String(p.surface_min), bati_max: String(p.bati_max), pente_max: String(p.pente_max), largeur_min: String(p.largeur_min) });
  for (const z of p.zones) q.append("zones", z);
  for (const c of p.exclure) q.append("exclure", c);
  return q;
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  if (!r.ok) {
    const detail = await r.json().then((d: { detail?: unknown }) => (typeof d.detail === "string" ? d.detail : null)).catch(() => null);
    throw new Error(detail ?? `Erreur ${r.status} du service.`);
  }
  return r.json() as Promise<T>;
}
const memo = new Map<string, Promise<unknown>>();
function enCache<T>(url: string): Promise<T> {
  if (!memo.has(url)) memo.set(url, json<T>(url).catch((e) => { memo.delete(url); throw e; }));
  return memo.get(url) as Promise<T>;
}
const D = `${DEMO}/foncier`;

export async function prix(niveau: Niveau, typologie: Typologie, annee: number | null): Promise<GroupePrix[]> {
  if (MODE === "demo") {
    const tous = await enCache<GroupePrix[]>(`${D}/prix.json`);
    return tous.filter((g) => g.niveau === niveau && g.typologie === typologie && g.annee === annee);
  }
  const q = new URLSearchParams({ niveau, typologie });
  if (annee) q.set("annee", String(annee));
  return (await enCache<{ groupes: GroupePrix[] }>(`${API}/foncier/prix?${q}`)).groupes;
}

// Série annuelle d'un groupe : métropole ou commune.
export async function serie(niveau: Niveau, code: string, typologie: Typologie): Promise<GroupePrix[]> {
  if (MODE === "demo") {
    const tous = await enCache<GroupePrix[]>(`${D}/prix.json`);
    return tous.filter((g) => g.niveau === niveau && g.code === code && g.typologie === typologie && g.annee !== null);
  }
  const q = new URLSearchParams({ niveau, typologie, code, toutes_annees: "true" });
  return (await enCache<{ groupes: GroupePrix[] }>(`${API}/foncier/prix?${q}`)).groupes.filter((g) => g.annee !== null);
}

export const bilanDvf = () => enCache<BilanDvf>(MODE === "demo" ? `${D}/bilan.json` : `${API}/foncier/prix/bilan`);
export const hypotheses = () => enCache<Hypotheses>(MODE === "demo" ? `${D}/hypotheses.json` : `${API}/foncier/potentiel/hypotheses`);

// Démo : table des candidats en colonnes, pour compter dans le navigateur.
interface TableDemo {
  communes: string[]; zones: string[]; emprises: string[];
  insee: number[]; surface: number[]; bati: number[]; pente: number[]; largeur: number[]; zone: number[]; emprise: number[]; inconstructible: number[];
  drapeaux: number[]; lon: number[]; lat: number[];
}
const BITS: Critere[] = ["emplacement_reserve", "oap", "paysage", "risque", "patrimoine", "entoure"];
export interface CandidatDemo extends Candidat { insee: string; lon: number; lat: number }

export async function candidatsDemo(): Promise<CandidatDemo[]> {
  const t = await enCache<TableDemo>(`${D}/candidats.json`);
  return t.surface.map((surface, i) => {
    const bits = t.drapeaux[i];
    const drapeau = (c: Critere) => (bits & (1 << BITS.indexOf(c))) !== 0;
    return {
      insee: t.communes[t.insee[i]], surface_m2: surface, bati_pct: t.bati[i], pente_pct: Math.max(t.pente[i], 0), pente_inconnue: t.pente[i] < 0,
      largeur_m: t.largeur[i], entoure: drapeau("entoure"),
      typezone: t.zones[t.zone[i]], emprise: t.emprises[t.emprise[i]], inconstructible_pct: t.inconstructible[i],
      emplacement_reserve: drapeau("emplacement_reserve"), oap: drapeau("oap"), paysage: drapeau("paysage"), risque: drapeau("risque"), patrimoine: drapeau("patrimoine"),
      lon: t.lon[i], lat: t.lat[i],
    };
  });
}

export function compter(liste: CandidatDemo[], p: Parametres, noms: Map<string, string>): Potentiel {
  const parCommune = new Map<string, { nb: number; surface: number }>();
  const vigilance: Vigilance = { oap: 0, paysage: 0, risque: 0, patrimoine: 0, emplacement_reserve: 0, pente_inconnue: 0, entoure: 0 };
  for (const c of liste) {
    if (!retenue(c, p)) continue;
    const e = parCommune.get(c.insee) ?? { nb: 0, surface: 0 };
    e.nb += 1;
    e.surface += c.surface_m2;
    parCommune.set(c.insee, e);
    for (const k of Object.keys(vigilance) as (keyof Vigilance)[]) if (c[k]) vigilance[k] += 1;
  }
  const communes = [...parCommune.entries()]
    .map(([insee, e]) => ({ insee, nom: noms.get(insee) ?? null, nb: e.nb, surface_ha: Math.round(e.surface / 1000) / 10 }))
    .sort((a, b) => b.nb - a.nb);
  return {
    total: { nb: communes.reduce((s, c) => s + c.nb, 0), surface_ha: Math.round(communes.reduce((s, c) => s + c.surface_ha, 0) * 10) / 10 },
    communes, vigilance,
  };
}

export function potentiel(p: Parametres): Promise<Potentiel> {
  return json(`${API}/foncier/potentiel?${versRequete(p)}`);
}

// Point dans un polygone simple (lancer de rayon) : suffit pour compter les candidats d'un secteur en démo.
export function dansPolygone(lon: number, lat: number, poly: Polygon): boolean {
  const anneau = poly.coordinates[0];
  let dedans = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i];
    const [xj, yj] = anneau[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

export async function secteurs(liste: { nom: string; geometrie: Polygon }[], p: Parametres): Promise<ResultatSecteur[]> {
  if (MODE === "demo") {
    // Démo : seul le potentiel est calculé. Prix, zonage et bâti demandent la base.
    const tous = await candidatsDemo();
    return liste.map((s) => {
      const dedans = tous.filter((c) => dansPolygone(c.lon, c.lat, s.geometrie) && retenue(c, p));
      return {
        nom: s.nom, surface_ha: Math.round(aire(s.geometrie) / 1000) / 10, zonage: null, bati: null, prix: null,
        potentiel: { nb: dedans.length, surface_ha: Math.round(dedans.reduce((t, c) => t + c.surface_m2, 0) / 100) / 100 },
      };
    });
  }
  const r = await json<{ secteurs: ResultatSecteur[] }>(`${API}/foncier/secteurs`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secteurs: liste, parametres: p }),
  });
  return r.secteurs;
}

// Aire approchée en m² (projection équirectangulaire locale) : précise à moins de 1 % à l'échelle d'un secteur.
export function aire(poly: Polygon): number {
  const anneau = poly.coordinates[0];
  const lat0 = (anneau.reduce((s, c) => s + c[1], 0) / anneau.length) * (Math.PI / 180);
  const kx = 111320 * Math.cos(lat0);
  const ky = 111132;
  let s = 0;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) s += (anneau[j][0] * kx) * (anneau[i][1] * ky) - (anneau[i][0] * kx) * (anneau[j][1] * ky);
  return Math.abs(s / 2);
}

const CRITERES: Critere[] = ["parc", "equipement", "parking", "cimetiere", "inconstructible", "emplacement_reserve", "oap", "paysage", "risque", "patrimoine", "pente_inconnue", "entoure"];
const borne = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : min);

// Paramètres du potentiel dans l'URL : « surface,bâti,pente,largeur,zones,exclusions ».
export function encoderParametres(p: Parametres): string {
  return [p.surface_min, p.bati_max, p.pente_max, p.largeur_min, p.zones.join("."), p.exclure.join(".")].join(",");
}

export function decoderParametres(texte: string | null): Parametres {
  if (!texte) return PARAMETRES_DEFAUT;
  const [s, b, pe, l, z, e] = texte.split(",");
  const zones = (z ?? "").split(".").filter((x): x is Zone => ZONES.includes(x as Zone));
  return {
    surface_min: borne(Number(s), 150, 50000),
    bati_max: borne(Number(b), 0, 29),
    pente_max: borne(Number(pe), 0, 100),
    largeur_min: borne(Number(l), 0, 50),
    zones: zones.length ? zones : PARAMETRES_DEFAUT.zones,
    exclure: (e ?? "").split(".").filter((x): x is Critere => CRITERES.includes(x as Critere)),
  };
}
