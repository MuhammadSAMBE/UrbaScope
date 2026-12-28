// Droit des sols : Sitadel agrégé, dossiers fictifs, règles d'alerte. API en mode complet, fichiers en démo.
import type { FeatureCollection, Point } from "geojson";
import { API, DEMO, MODE } from "../config";
import type { Fiche } from "./acces";

export type Fichier = "logements" | "locaux" | "amenager" | "demolir";
export const FICHIERS: { id: Fichier; libelle: string }[] = [
  { id: "logements", libelle: "Autorisations créant des logements" },
  { id: "locaux", libelle: "Autorisations créant des locaux non résidentiels" },
  { id: "amenager", libelle: "Permis d'aménager" },
  { id: "demolir", libelle: "Permis de démolir" },
];
export type Statut = "incomplet" | "en instruction" | "en consultation" | "décidé";
export const STATUTS: Statut[] = ["incomplet", "en instruction", "en consultation", "décidé"];
export type TypeDau = "PCMI" | "PC" | "DP" | "PA" | "PD";

export interface Carreau { annee: number; type_dau: string; nb: number; nb_annule: number; nb_lgt: number; surf_loc: number }
export interface LigneCommune { insee: string; nom: string | null; annee: number; nb: number; nb_annule: number; nb_commence: number; nb_lgt: number; nb_lgt_ind: number; nb_lgt_col: number; surf_loc: number }
export interface Precision { precision: { fichier: Fichier; precision: "parcelle" | "section" | "commune"; nb: number }[] }
export interface Dossier {
  id: number; numero: string; type_dau: TypeDau; idu: string; insee: string; commune: string | null; objet: string;
  date_depot: string; date_limite: string | null; statut: Statut; decision: string | null; jours_restants: number | null;
  motif_majoration: string | null; lon: number; lat: number;
}
export interface Evenement { date_evenement: string; etape: string; libelle: string }
export interface Consultation { service: string; motif: string; date_envoi: string; date_avis: string | null; avis: string | null }
export interface DetailDossier extends Dossier {
  date_complet: string | null; delai_mois: number; majoration_mois: number; surface_plancher: number | null; nb_logements: number | null;
  date_decision: string | null; date_reference: string; evenements: Evenement[]; consultations: Consultation[];
}
export interface ListeDossiers { avertissement: string; date_reference: string | null; dossiers: Dossier[] }
export interface Regles {
  delais: Record<TypeDau, { mois: number; libelle: string }>;
  majoration: string[];
  alertes_sup: Record<string, string>;
  alertes_psc: { typepsc: string; stypepsc: string | null; texte: string }[];
  references: string;
}
export interface Alerte { origine: "servitude" | "prescription"; code: string; nom: string | null; texte: string }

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
const D = `${DEMO}/ads`;

export const carreaux = (f: Fichier) =>
  enCache<FeatureCollection<Point, Carreau>>(MODE === "demo" ? `${D}/carreaux_${f}.json` : `${API}/ads/sitadel/carreaux?fichier=${f}`);
export const parCommune = (f: Fichier) => enCache<LigneCommune[]>(MODE === "demo" ? `${D}/communes_${f}.json` : `${API}/ads/sitadel/communes?fichier=${f}`);
export const precision = () => enCache<Precision>(MODE === "demo" ? `${D}/precision.json` : `${API}/ads/sitadel/precision`);
export const regles = () => enCache<Regles>(MODE === "demo" ? `${D}/regles.json` : `${API}/ads/regles`);
export const listeDossiers = () => enCache<ListeDossiers>(MODE === "demo" ? `${D}/dossiers.json` : `${API}/ads/dossiers`);

export async function detailDossier(id: number): Promise<DetailDossier> {
  if (MODE === "demo") {
    const tous = await enCache<Record<string, DetailDossier>>(`${D}/details.json`);
    const d = tous[String(id)];
    if (!d) throw new Error("Aucune donnée pour cette demande.");
    return d;
  }
  return json(`${API}/ads/dossiers/${id}`);
}

// Même règle que alertes() dans api/routes/ads.py : servitudes d'abord, puis une alerte par code de prescription.
export function alertes(f: Pick<Fiche, "servitudes" | "prescriptions">, r: Regles): Alerte[] {
  const sortie: Alerte[] = [];
  for (const s of f.servitudes) {
    const texte = r.alertes_sup[s.categorie.toLowerCase()];
    if (texte) sortie.push({ origine: "servitude", code: s.categorie, nom: s.nomsuplitt, texte });
  }
  const vus = new Set<string>();
  for (const p of f.prescriptions) {
    for (const a of r.alertes_psc) {
      const cle = `${a.typepsc}-${a.stypepsc ?? ""}`;
      if (p.typepsc === a.typepsc && (a.stypepsc === null || p.stypepsc === a.stypepsc) && !vus.has(cle)) {
        vus.add(cle);
        sortie.push({ origine: "prescription", code: `${p.typepsc}-${p.stypepsc}`, nom: p.libelle, texte: a.texte });
      }
    }
  }
  return sortie;
}

export function majoration(f: Pick<Fiche, "servitudes">, r: Regles): boolean {
  return f.servitudes.some((s) => r.majoration.includes(s.categorie.toLowerCase()));
}
