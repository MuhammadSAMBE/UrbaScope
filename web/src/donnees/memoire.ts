// Mémoire du PLUi : versions, zones changées entre deux dates, histoire d'une parcelle.
// L'API et les fichiers de la démo ont la même forme, sauf l'histoire des parcelles, compactée par commune en démo.
import type { FeatureCollection, Geometry } from "geojson";
import { API, DEMO, MODE } from "../config";

export interface Procedure { procedure: string; date: string; page: number; reglement_graphique: boolean; depot_propre: boolean }
export interface DepotEcarte { gpu_id: string; depot: string; zonage_identique_a: string[] }
export interface Version {
  version: string; date_version: string; depot: string; depots: number; date_fichiers: string;
  nb_zones: number; nb_prescriptions: number; precedente: string | null;
  surface_ha_precedente: number | null; parcelles_precedente: number;
  procedures: Procedure[] | null; depots_ecartes: DepotEcarte[] | null;
}
export type Classe = "vers_an" | "ouverture" | "hausse" | "baisse" | "nouveau_secteur" | "nom" | "non_classe";
export interface Morceau {
  id: number; lib_avant: string; lib_apres: string; type_avant: string; type_apres: string;
  classe: Classe; nouveau: boolean; insee: string; surface_m2: number;
}
export interface Paire {
  avant: string; apres: string; surface_ha: number; parcelles: number; nb_communes: number; methode: string;
  classes: { classe: Classe; surface_ha: number; morceaux: number; parcelles: number }[];
  communes: { insee: string; nom: string; surface_ha: number; parcelles: number }[];
  morceaux: FeatureCollection<Geometry, Morceau>;
}
export interface RegleZone {
  libelle: string; ligne: string | null; reglement: string | null;
  hauteur_m: number | null; hauteur_libre: boolean; page_hauteur: number | null;
  emprise_pct: number | null; emprise_libre: boolean; page_emprise: number | null; note: string | null;
}
export interface Histoire {
  idu: string;
  versions: { version: string; zones: string; types: string }[];
  changements: { avant: string; apres: string; part: number; classe: Classe }[];
}

// Ordre d'affichage : du changement le plus fort au plus faible. Palette « bright » de Paul Tol.
export const CLASSES: Record<Classe, { libelle: string; couleur: string }> = {
  vers_an: { libelle: "Passage en zone agricole ou naturelle", couleur: "#228833" },
  ouverture: { libelle: "Ouverture à l'urbanisation", couleur: "#AA3377" },
  hausse: { libelle: "Constructibilité en hausse", couleur: "#EE6677" },
  baisse: { libelle: "Constructibilité en baisse", couleur: "#4477AA" },
  nouveau_secteur: { libelle: "Nouveau secteur", couleur: "#CCBB44" },
  nom: { libelle: "Simple changement de nom", couleur: "#66CCEE" },
  non_classe: { libelle: "Non classé", couleur: "#BBBBBB" },
};

export const REGLEMENT_ZONE = "https://sitdl.lametro.fr/urba_posplu/Webcarto/Reglement_zonage/";
export const TABLEAU_PROCEDURES = "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/0_Procedure/Tableau_procedures.pdf";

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

export const versions = (): Promise<Version[]> => enCache(MODE === "demo" ? `${DEMO}/memoire/versions.json` : `${API}/memoire/versions`);
export const regles = (): Promise<RegleZone[]> => enCache(MODE === "demo" ? `${DEMO}/memoire/regles.json` : `${API}/memoire/regles`);
// Contrôle CNIG des versions, avec les règles valables pour toutes.
export interface ControleVersions {
  methode: string;
  regles: { code: string; libelle: string; gravite: string; page: number | null; raison: string | null; gardee: boolean }[];
  lignes: { version: string; regle: string; gravite: string; libelle: string; page: number | null; restantes: number; apparues: number; corrigees: number; exemple: string | null }[];
}
export const controleVersions = (): Promise<ControleVersions> =>
  enCache(MODE === "demo" ? `${DEMO}/memoire/controle.json` : `${API}/memoire/controle`);
export const paire = (avant: string, apres: string): Promise<Paire> =>
  enCache(MODE === "demo" ? `${DEMO}/memoire/paires/${avant}_${apres}.json` : `${API}/memoire/paires/${avant}/${apres}`);

// Démo : par commune, une entrée par parcelle ; seules les versions où la zone change sont écrites.
type HistoireCompacte = { v: [string, string, string][]; c: [string, string, number, Classe][] };
export function deplier(idu: string, e: HistoireCompacte | undefined, toutes: string[]): Histoire {
  if (!e) return { idu, versions: [], changements: [] };
  const out: Histoire["versions"] = [];
  let k = 0;
  for (const v of toutes) {
    while (k + 1 < e.v.length && e.v[k + 1][0] <= v) k++;
    if (e.v[k][0] <= v) out.push({ version: v, zones: e.v[k][1], types: e.v[k][2] });
  }
  return { idu, versions: out, changements: e.c.map(([avant, apres, part, classe]) => ({ avant, apres, part, classe })) };
}

export async function histoire(idu: string): Promise<Histoire> {
  if (MODE !== "demo") return json(`${API}/memoire/parcelles/${encodeURIComponent(idu)}`);
  const [table, vs] = await Promise.all([
    enCache<Record<string, HistoireCompacte>>(`${DEMO}/memoire/parcelles/${idu.slice(0, 5)}.json`).catch(() => ({}) as Record<string, HistoireCompacte>),
    versions(),
  ]);
  return deplier(idu, table[idu], vs.map((v) => v.version));
}

export const dateCourte = (v: string) => `${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}`;

// Règle de hauteur et d'emprise lue pour un libellé, en phrase, avec la page du règlement.
const valeur = (x: number | null, libre: boolean, unite: string) =>
  libre ? "non réglementée" : x === null ? "non lisible" : `${x.toLocaleString("fr-FR")} ${unite}`;
export function lienPage(r: RegleZone, page: number | null): string | null {
  return r.reglement && page ? `${REGLEMENT_ZONE}${r.reglement}.pdf#page=${page}` : null;
}
export interface Comparaison { critere: string; avant: string; apres: string; lienAvant: string | null; lienApres: string | null }
export function comparer(ra: RegleZone | undefined, rb: RegleZone | undefined): Comparaison[] | null {
  if (!ra?.reglement || !rb?.reglement) return null;
  return [
    { critere: "Hauteur maximale", avant: valeur(ra.hauteur_m, ra.hauteur_libre, "m"), apres: valeur(rb.hauteur_m, rb.hauteur_libre, "m"), lienAvant: lienPage(ra, ra.page_hauteur), lienApres: lienPage(rb, rb.page_hauteur) },
    { critere: "Emprise au sol maximale", avant: valeur(ra.emprise_pct, ra.emprise_libre, "%"), apres: valeur(rb.emprise_pct, rb.emprise_libre, "%"), lienAvant: lienPage(ra, ra.page_emprise), lienApres: lienPage(rb, rb.page_emprise) },
  ];
}

// Modification n°3 : changements de zone annoncés par la notice du projet et constatés dans les versions.
export type StatutAnnonce = "annonce_retrouve" | "annonce_non_retrouve" | "constate_non_annonce";
export interface LigneAnnonce {
  insee: string; nom: string; statut: StatutAnnonce; point: string | null; volume: string | null; page: number | null;
  titre: string | null; lib_avant: string; lib_apres: string; morceaux: number; surface_m2: number; classe: Classe | null;
  ids: number[]; parcelles: string[]; parcelles_retrouvees: string[]; partage: string[]; lecture: string | null;
}
export interface Annonce {
  avant: string; apres: string; methode: string; notice: string;
  communes: { insee: string; nom: string; volume: string; points_lus: string; sans_zonage: string }[];
  lignes: LigneAnnonce[];
}
export const STATUTS: Record<StatutAnnonce, string> = {
  annonce_retrouve: "Annoncé et retrouvé",
  annonce_non_retrouve: "Annoncé et non retrouvé",
  constate_non_annonce: "Constaté et non annoncé",
};
const VOLUMES: Record<string, string> = {
  "2": "Notice_Vol_2_modifs_portee_metropolitaine.pdf",
  "3_1": "Notice_Vol_3_1_modifs_portee_communale.pdf",
  "3_2": "Notice_Vol_3_2_modifs_portee_communale.pdf",
};
export const lienNotice = (base: string, volume: string | null, page: number | null): string | null =>
  volume && VOLUMES[volume] ? `${base}${VOLUMES[volume]}${page ? `#page=${page}` : ""}` : null;
export const annonce = (): Promise<Annonce> => enCache(MODE === "demo" ? `${DEMO}/memoire/annonce.json` : `${API}/memoire/annonce`);

// Et après : autorisations et ventes avant et après chaque procédure, parcelles changées et voisines.
export type Groupe = "changees" | "voisines";
export interface LigneApres {
  version: string; precedente: string; effet: string; classe: Classe; groupe: Groupe; parcelles: number;
  jours_sitadel: number | null; aut_avant: number | null; aut_apres: number | null; lgt_avant: number | null; lgt_apres: number | null;
  jours_dvf: number | null; ventes_avant: number | null; ventes_apres: number | null;
  prix: { typologie: string; periode: "avant" | "apres"; ventes: number; prix_median: number | null }[] | null;
}
export interface Apres {
  methode: string; sitadel_parcelle_pct: number;
  passages: { version: string; precedente: string; effet: string; jours_sitadel: number | null; jours_dvf: number | null; procedures: string }[];
  lignes: LigneApres[];
}
export const apresChangement = (): Promise<Apres> => enCache(MODE === "demo" ? `${DEMO}/memoire/apres.json` : `${API}/memoire/apres`);

// Pour 100 parcelles, arrondi à l'unité au-delà de 10, au dixième en dessous. Null si la mesure manque.
export function pour100(n: number | null, parcelles: number): number | null {
  if (n === null || parcelles === 0) return null;
  const x = (100 * n) / parcelles;
  return x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
}
