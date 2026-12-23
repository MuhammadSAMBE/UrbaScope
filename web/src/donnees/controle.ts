// Données du contrôle CNIG : API en mode complet, fichiers précalculés en démo.
import { API, DEMO, MODE } from "../config";
import type { BBox } from "./acces";

export type Gravite = "bloquant" | "majeur" | "mineur" | "information";
export const GRAVITES: Gravite[] = ["bloquant", "majeur", "mineur", "information"];
export type IdJeu = "plui" | "migration" | "test_erreurs";

export interface Jeu { jeu: IdJeu; libelle: string; anomalies: number; controle: string }
export interface Standard { nom: string; date: string; url: string }
export interface Regle {
  code: string; famille: string; objet: string; libelle: string; gravite: Gravite; reference: string;
  page: number; origine: "standard" | "interprétation"; explication: string | null; lien: string;
}
export interface LigneBilan { regle: string; gravite: Gravite; libelle: string; page: number; origine: string; couche: string; nb: number; nb_objets: number | null; systematique: boolean }
export interface Bilan { jeu: IdJeu; libelle: string; standard: Standard; bilan: LigneBilan[]; communes: { insee: string; nom: string | null; nb: number }[] }
export interface Anomalie { id: number; regle: string; gravite: Gravite; couche: string; gid: number | null; valeur: string | null; message: string; insee: string | null; commune: string | null; bbox: BBox | null }
export interface Filtres { regle?: string | null; gravite?: Gravite | null; insee?: string | null }
export interface RegleMigration { code: string; objet: string; source: string; cible: string; traitement: "automatique" | "supprimé" | "ambigu" | "à compléter"; page: number; explication: string }
export interface Migration {
  standard_cible: Standard;
  regles: RegleMigration[];
  bilan: { regle: string; traitement: string; nb: number; nb_objets: number }[];
  comparaison: { regle: string; gravite: Gravite; libelle: string; page: number; avant: number; apres: number }[];
}
export interface LigneJournal { id: number; regle: string; traitement: string; couche: string; gid: number | null; avant: string | null; apres: string | null; proposition: string | null }

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Erreur ${r.status} du service.`);
  return r.json() as Promise<T>;
}
const memo = new Map<string, Promise<unknown>>();
function enCache<T>(url: string): Promise<T> {
  if (!memo.has(url)) memo.set(url, json<T>(url).catch((e) => { memo.delete(url); throw e; }));
  return memo.get(url) as Promise<T>;
}
const D = `${DEMO}/controle`;

export const jeux = () => enCache<Jeu[]>(MODE === "demo" ? `${D}/jeux.json` : `${API}/controle/jeux`);
export const regles = () => enCache<{ standard: Standard; regles: Regle[] }>(MODE === "demo" ? `${D}/regles.json` : `${API}/controle/regles`);
export const bilan = (jeu: IdJeu) => enCache<Bilan>(MODE === "demo" ? `${D}/bilan_${jeu}.json` : `${API}/controle/bilan?jeu=${jeu}`);
export const migration = () => enCache<Migration>(MODE === "demo" ? `${D}/migration.json` : `${API}/controle/migration`);

function parametres(jeu: IdJeu, f: Filtres): URLSearchParams {
  const p = new URLSearchParams({ jeu });
  if (f.regle) p.set("regle", f.regle);
  if (f.gravite) p.set("gravite", f.gravite);
  if (f.insee) p.set("insee", f.insee);
  return p;
}

export function filtrer(liste: Anomalie[], f: Filtres): Anomalie[] {
  return liste.filter((a) => (!f.regle || a.regle === f.regle) && (!f.gravite || a.gravite === f.gravite) && (!f.insee || a.insee === f.insee));
}

export async function anomalies(jeu: IdJeu, f: Filtres, limite: number, decalage: number): Promise<{ total: number; anomalies: Anomalie[] }> {
  if (MODE === "demo") {
    const toutes = filtrer(await enCache<Anomalie[]>(`${D}/anomalies_${jeu}.json`), f);
    return { total: toutes.length, anomalies: toutes.slice(decalage, decalage + limite) };
  }
  const p = parametres(jeu, f);
  p.set("limite", String(limite));
  p.set("decalage", String(decalage));
  return json(`${API}/controle/anomalies?${p}`);
}

const COLONNES = ["id", "regle", "gravite", "couche", "gid", "valeur", "message", "insee", "commune"] as const;

export function versCsv(liste: Anomalie[]): string {
  const cellule = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\ufeff" + [COLONNES.join(";"), ...liste.map((a) => COLONNES.map((c) => cellule(a[c])).join(";"))].join("\n");
}

// Démo : le CSV est construit dans le navigateur, avec les mêmes filtres que la liste.
export async function exportCsv(jeu: IdJeu, f: Filtres): Promise<{ url: string; nom: string }> {
  if (MODE === "complet") return { url: `${API}/controle/export.csv?${parametres(jeu, f)}`, nom: `anomalies_${jeu}.csv` };
  const toutes = filtrer(await enCache<Anomalie[]>(`${D}/anomalies_${jeu}.json`), f);
  return { url: URL.createObjectURL(new Blob([versCsv(toutes)], { type: "text/csv;charset=utf-8" })), nom: `anomalies_${jeu}.csv` };
}

// Le GeoPackage filtré demande l'API. En démo, le fichier complet est précalculé.
export function exportGpkg(jeu: IdJeu, f: Filtres): { url: string; filtre: boolean } {
  return MODE === "complet"
    ? { url: `${API}/controle/export.gpkg?${parametres(jeu, f)}`, filtre: true }
    : { url: `${D}/anomalies_${jeu}.gpkg.zip`, filtre: false };
}

export async function journal(regle: string): Promise<{ total: number; journal: LigneJournal[] }> {
  if (MODE === "demo") return enCache(`${D}/journal_${regle}.json`);
  return json(`${API}/controle/migration/journal?regle=${regle}&limite=50`);
}
