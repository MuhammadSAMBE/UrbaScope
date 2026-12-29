// Accès aux données. Le reste de l'interface ignore si elles viennent de l'API ou des fichiers de démo.
import type { Geometry } from "geojson";
import { API, DEMO, GEOCODEUR, MENTION, MODE } from "../config";

export type BBox = [number, number, number, number];

export interface Commune { insee: string; nom: string; pilote: boolean; bbox: BBox }
export interface ResultatRecherche { type: "parcelle" | "commune" | "adresse"; libelle: string; code: string; bbox: BBox; point?: [number, number] }
export interface ZoneParcelle { libelle: string; libelong: string | null; typezone: string; urlfic: string | null; surface_m2: number; part: number }
export interface PrescriptionParcelle { geom_type: "s" | "l" | "p"; libelle: string; txt: string | null; typepsc: string; stypepsc: string; urlfic: string | null; libelle_cnig: string; surface_m2: number | null }
export interface ServitudeParcelle { categorie: string; nomsuplitt: string | null; typeass: string | null; fichier: string | null }
export interface Source { source_id: string; nom: string; producteur: string; licence: string; version: string | null; date_version: string | null; date_telechargement: string | null }
export interface Fiche {
  parcelle: { idu: string; insee: string; commune: string; section: string; numero: string; contenance: number | null; surface_sig_m2: number; bbox: BBox; geometrie?: Geometry };
  zones: ZoneParcelle[];
  prescriptions: PrescriptionParcelle[];
  servitudes: ServitudeParcelle[];
  document: { idurba: string; datappro: string; nomproc: string | null; nomreg: string | null; urlplan: string | null; siteweb: string | null } | null;
  sources: Source[];
  mention: string;
}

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

export const communes = (): Promise<Commune[]> => enCache(MODE === "demo" ? `${DEMO}/communes.json` : `${API}/communes`);
export interface ChiffresCles {
  parcelles: number; communes: number; zones: number; prescriptions: number;
  parcelles_regle_modifiee: number; communes_regle_modifiee: number; version_avant: string; version_apres: string;
}
export const chiffresCles = (): Promise<ChiffresCles> => enCache(MODE === "demo" ? `${DEMO}/chiffres.json` : `${API}/chiffres`);
export const sources = (): Promise<Source[]> => enCache(MODE === "demo" ? `${DEMO}/sources.json` : `${API}/sources`);

// Fichiers de la démo : un dictionnaire commun et une table de fiches par commune.
interface Dico {
  zones: Omit<ZoneParcelle, "surface_m2" | "part">[];
  psc: Omit<PrescriptionParcelle, "surface_m2">[];
  sup: ServitudeParcelle[];
  document: Fiche["document"];
}
type EntreeDemo = { s: string; n: string; c: number | null; a: number; b: BBox; z: [number, number, number][]; p: [number, number | null][]; v: number[] };

async function ficheDemo(idu: string): Promise<Fiche> {
  const insee = idu.slice(0, 5);
  const [dico, table, coms, srcs] = await Promise.all([
    enCache<Dico>(`${DEMO}/dictionnaire.json`),
    enCache<Record<string, EntreeDemo>>(`${DEMO}/fiches/${insee}.json`),
    communes(),
    sources(),
  ]);
  const e = table[idu];
  if (!e) throw new Error("Aucune donnée pour cette demande.");
  return {
    parcelle: { idu, insee, commune: coms.find((c) => c.insee === insee)?.nom ?? insee, section: e.s, numero: e.n, contenance: e.c, surface_sig_m2: e.a, bbox: e.b },
    zones: e.z.map(([i, part, surface]) => ({ ...dico.zones[i], part, surface_m2: surface })),
    prescriptions: e.p.map(([i, surface]) => ({ ...dico.psc[i], surface_m2: surface })),
    servitudes: e.v.map((i) => dico.sup[i]),
    document: dico.document,
    sources: srcs.filter((s) => ["gpu_plui", "gpu_sup", "etalab_cadastre"].includes(s.source_id)),
    mention: MENTION,
  };
}

export function fiche(idu: string): Promise<Fiche> {
  return MODE === "demo" ? ficheDemo(idu) : json(`${API}/parcelles/${encodeURIComponent(idu)}/fiche`);
}

const RE_IDU = /^\d{5}[0-9A-Z]{3}[0-9A-Z]{2}\d{4}$/;
const RE_REF = /^(.*?)\s*\b([0-9]?[A-Z]{1,2}|[0-9]{1,2}[A-Z])\s*0*(\d{1,4})$/;

async function rechercheDemo(q: string): Promise<ResultatRecherche[]> {
  const texte = q.toUpperCase().replace(/\s+/g, " ").trim();
  const coms = await communes();
  const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const out: ResultatRecherche[] = [];
  const compact = texte.replace(/ /g, "");
  if (RE_IDU.test(compact)) {
    const t = await enCache<Record<string, EntreeDemo>>(`${DEMO}/fiches/${compact.slice(0, 5)}.json`).catch(() => ({}) as Record<string, EntreeDemo>);
    const e = t[compact];
    if (e) out.push({ type: "parcelle", libelle: `section ${e.s}, n° ${e.n}`, code: compact, bbox: e.b });
  }
  const m = RE_REF.exec(texte);
  if (m && !out.length && m[1]) {
    const c = coms.find((x) => x.insee === m[1] || sansAccent(x.nom).startsWith(sansAccent(m[1])));
    if (c) {
      const t = await enCache<Record<string, EntreeDemo>>(`${DEMO}/fiches/${c.insee}.json`);
      for (const [idu, e] of Object.entries(t)) {
        if (e.s.toUpperCase() === m[2] && Number(e.n) === Number(m[3])) out.push({ type: "parcelle", libelle: `${c.nom}, section ${e.s}, n° ${e.n}`, code: idu, bbox: e.b });
      }
    }
  }
  for (const c of coms) if (sansAccent(c.nom).includes(sansAccent(q))) out.push({ type: "commune", libelle: c.nom, code: c.insee, bbox: c.bbox });
  return out.slice(0, 10);
}

interface ReponseGeocodeur { features: { geometry: { coordinates: [number, number] }; properties: { label: string; citycode: string; id: string } }[] }

// Géocodeur public de la Géoplateforme, limité aux 49 communes du PLUi.
async function adresses(q: string): Promise<ResultatRecherche[]> {
  if (q.length < 4 || RE_IDU.test(q.replace(/ /g, ""))) return [];
  const coms = await communes();
  const codes = new Set(coms.map((c) => c.insee));
  const url = `${GEOCODEUR}?q=${encodeURIComponent(q)}&index=address&limit=10&lat=45.17&lon=5.73`;
  try {
    const r = await json<ReponseGeocodeur>(url);
    return r.features
      .filter((f) => codes.has(f.properties.citycode))
      .slice(0, 5)
      .map((f) => {
        const [x, y] = f.geometry.coordinates;
        return { type: "adresse" as const, libelle: f.properties.label, code: f.properties.id, point: [x, y] as [number, number], bbox: [x - 0.001, y - 0.0007, x + 0.001, y + 0.0007] as BBox };
      });
  } catch {
    return [];
  }
}

export async function rechercher(q: string): Promise<ResultatRecherche[]> {
  const local = MODE === "demo" ? rechercheDemo(q) : json<ResultatRecherche[]>(`${API}/recherche?q=${encodeURIComponent(q)}`);
  const [a, b] = await Promise.all([local.catch(() => []), adresses(q)]);
  return [...a, ...b];
}

export async function parcelleAuPoint(lon: number, lat: number): Promise<string | null> {
  if (MODE === "demo") return null;
  try {
    return (await json<{ idu: string }>(`${API}/parcelles/au-point?lon=${lon}&lat=${lat}`)).idu;
  } catch {
    return null;
  }
}
