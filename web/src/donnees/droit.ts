// Fiche parcelle, volet droit de l'urbanisme : faits venus de l'API ou de la démo, et calcul de l'avis.
// L'avis ne dit que ce que les données publiées permettent de dire. Tout doute donne « à vérifier ».
import type { Geometry } from "geojson";
import { API, DEMO, MODE } from "../config";
import type { BBox, Source } from "./acces";

export type Projet = "maison" | "extension" | "division" | "demolition" | "cloture";
export const PROJETS: { id: Projet; libelle: string }[] = [
  { id: "maison", libelle: "Construire une maison" },
  { id: "extension", libelle: "Agrandir une construction" },
  { id: "division", libelle: "Diviser le terrain" },
  { id: "demolition", libelle: "Démolir" },
  { id: "cloture", libelle: "Poser une clôture" },
];

export type Niveau = "favorable" | "sous_conditions" | "defavorable" | "a_verifier";
export const LIBELLES_NIVEAU: Record<Niveau, string> = {
  favorable: "Favorable",
  sous_conditions: "Sous conditions",
  defavorable: "Défavorable",
  a_verifier: "À vérifier",
};
// Ordre de gravité : un fait certain qui bloque l'emporte sur un doute, un doute sur une condition.
const RANG: Record<Niveau, number> = { favorable: 0, sous_conditions: 1, a_verifier: 2, defavorable: 3 };

export type Effet = "interdit" | "limite" | "oblige" | "protège" | "informe";

export interface ZoneDroit {
  libelle: string; libelong: string | null; typezone: string; urlfic: string | null; surface_m2: number; part: number;
  // Article 1.1 du règlement de zone, quand il interdit ou conditionne le logement neuf.
  logement?: "interdit" | "conditionnel" | null; logement_secteur?: string | null; logement_exception?: string | null;
  logement_page?: number | null; logement_extrait?: string | null;
}
export interface PrescriptionDroit {
  geom_type: "s" | "l" | "p"; gid: number; libelle: string; txt: string | null; typepsc: string; stypepsc: string;
  effet: Effet; effet_inconnu: boolean; resume: string | null; section: string | null;
  libelle_cnig: string | null; page_cnig: number | null; document: string | null; url: string | null; page: number | null;
  methode: string; surface_m2: number | null; part: number | null; longueur_m: number | null;
}
export interface ActeSup { type: string | null; decision: string | null; date: string | null; url: string | null }
export interface ServitudeDroit {
  categorie: string; nom: string | null; typeass: string | null; typegen: string | null; geometrie_fictive: boolean;
  protection: "classé" | "inscrit" | null; gestionnaire: string | null; actes: ActeSup[]; surface_m2: number; part: number;
  titre: string | null; effet: Effet | null; resume: string | null; document: string | null; document_page: number | null;
  page_liste: number | null; plan: string | null; idsup?: string | null;
}
// Catégorie citée pour la commune par l'annexe 1A1 du PLUi, sans périmètre dans les données publiées.
export interface SupAbsente { code: string; titre: string; page: number; plan: string | null }
export type StatutPreemption = "oui" | "non" | "à vérifier";
export interface Preemption {
  statuts: { type: "dpu" | "dpur" | "zad"; statut: StatutPreemption; part: number; couverture: number; methode: "zonage" | "atlas" }[];
  deliberations: { type: "DPU" | "DPUR" | "ZAD"; insee: string | null; secteur: string; dates: string; page: number }[];
  planches: { planche: string; page: number; statut: "calée" | "non calée"; carreaux_mesures: number | null;
    erreur_mediane_m: number | null; erreur_p90_m: number | null; erreur_max_m: number | null }[];
  commune: { part_calee: number; planches_calees: number; planches_non_calees: number } | null;
  notice_url: string; atlas_url: string;
}
export interface ZonePprn {
  id_gaspar: string; idsup: string; libelle: string; zonage: string; reglement: string;
  typereg: "00" | "01" | "02" | "03"; codes: string | null; part: number; present: boolean; tolerance_m: number;
}
export interface TypeReg { code: string; libelle: string; nom?: string; codeZone?: string }
export interface Risques {
  commune: { sismicite_code: string | null; sismicite: string | null; radon_classe: string | null } | null;
  ppr: { id_gaspar: string; famille: "PPRN" | "PPRT" | "PPRM"; libelle: string | null; modele: string | null;
    date_modification: string | null; zonage_existe: boolean | null; types: TypeReg[] }[];
  pprt: { id_gaspar: string; nom: string | null; codezone: string | null; typereg: string | null; urlfic: string | null; part: number }[];
  // Zonage des PPRN publié par la DDT : une ligne par régime ("00" : hors de toute zone du plan).
  pprn?: ZonePprn[];
  argile: { classe: 1 | 2 | 3; part: number }[];
  sis: { id_inventaire: string; nom: string | null; part: number }[];
  taxe: { taux_communal: number | null; origine: "parcelle" | "section" | "commune" | null; date_effet: string | null;
    taux_departemental: number | null; date_effet_departement: string | null } | null;
  valeur_forfaitaire: { annee: number; euros_m2: number; source: string; verifie: string };
  annexes_url: string;
}
export interface FaitsDroit {
  parcelle: { idu: string; insee: string; commune: string; section: string; numero: string; contenance: number | null; surface_m2: number; bbox: BBox; geometrie?: Geometry };
  regles: { zones: ZoneDroit[]; prescriptions: PrescriptionDroit[]; document: { idurba: string; datappro: string; nomproc: string | null } | null };
  servitudes?: { touchees: ServitudeDroit[]; absentes: SupAbsente[]; liste_url: string };
  preemption?: Preemption;
  risques?: Risques;
  evolution?: Evolution;
  autorisations?: { sitadel: { fichier: string; type_dau: string; annee: number; nb: number; nb_annule: number; nb_lgt: number }[]; fenetre_m: number };
  sources: (Source & { url?: string | null })[];
  mention: string;
}

export interface Raison { niveau: Niveau; bloc: "A" | "B" | "C" | "D" | "E" | "F"; texte: string; regle?: string; lien?: string | null }
export interface Avis { niveau: Niveau; raisons: Raison[] }

export const URL_CNIG = "https://cnig.gouv.fr/IMG/pdf/252212_standard_cnig_plu_v2024_rev2025-06.pdf";
export const lienPage = (url: string | null | undefined, page: number | null | undefined) =>
  url ? (page ? `${url}#page=${page}` : url) : null;

const pct = (p: number) => `${(p * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %`;
// Une zone ou une prescription sous 5 % de la parcelle est signalée sans décider seule de l'avis :
// le projet peut s'implanter ailleurs sur le terrain.
const PART_DECISIVE = 0.05;
const PART_ENTIERE = 0.99;

const construit = (p: Projet) => p === "maison" || p === "extension";

/** Article 1.1 des zones U et AUc : logement neuf interdit ou conditionnel. Rien si la zone n'en dit rien. */
function logementZone(z: ZoneDroit, projet: Projet): Raison | null {
  if (!z.logement || !(z.typezone === "U" || z.typezone === "AUc")) return null;
  if (projet === "demolition" || projet === "cloture") return null;
  const base = (z.urlfic ?? "").replace(/^.*\/|\.pdf$/g, "");
  const lien = lienPage(z.urlfic, z.logement_page);
  const r = (niveau: Niveau, texte: string): Raison => ({ niveau, bloc: "A", texte, regle: `${z.typezone} ${z.libelle}, article 1.1`, lien });
  if (z.logement_secteur && !z.libelle.startsWith(z.logement_secteur)) return null;
  if (z.logement_exception) {
    if (z.libelle.startsWith(z.logement_exception)) return null;
    // Un libellé voisin de l'exception (UE1nv pour UE1v) ne permet pas de trancher.
    if (/v/.test(z.libelle.slice(base.length)))
      return r("a_verifier", `zone ${z.libelle} : exception du secteur ${z.logement_exception} à vérifier (« ${z.logement_extrait} »).`);
  }
  const nom = `zone ${z.libelle}${z.libelong ? ` (${z.libelong})` : ""}`;
  if (z.logement === "conditionnel")
    return r(projet === "maison" ? "sous_conditions" : "a_verifier", `${nom} : « ${z.logement_extrait} »`);
  if (projet === "maison") return r("defavorable", `${nom} : « ${z.logement_extrait} »`);
  return r("a_verifier", `${nom} : logement neuf interdit, projet à confronter à l'article 2.1.`);
}

/** Avis d'une zone pour un projet, d'après l'article 2.1 du règlement de la zone. */
export function avisZone(z: ZoneDroit, projet: Projet): Raison {
  const lien = z.urlfic;
  const nom = `zone ${z.libelle}${z.libelong ? ` (${z.libelong})` : ""}`;
  const r = (niveau: Niveau, texte: string): Raison => ({ niveau, bloc: "A", texte, regle: `${z.typezone} ${z.libelle}`, lien });
  if (projet === "demolition" || projet === "cloture") return r("favorable", `${nom} : le zonage ne fixe pas seul la règle de ce projet.`);
  if (/^(AL|NL)/.test(z.libelle)) return r("a_verifier", `${nom} : STECAL, règlement propre au secteur à lire.`);
  const regleLogement = logementZone(z, projet);
  if (regleLogement) return regleLogement;
  // Article 2.1 des 12 règlements AUc lus le 29/12/2026 : construire suppose une opération d'aménagement d'ensemble
  // compatible avec l'OAP sectorielle, le plus souvent sur toute la zone. L'extension de l'existant y fait souvent exception.
  if (z.typezone === "AUc") {
    if (projet === "extension") return r("a_verifier", `${nom} : extension de l'existant souvent admise hors opération d'ensemble, à lire à l'article 2.1.`);
    return r("sous_conditions", `${nom} : construction admise dans une opération d'aménagement d'ensemble compatible avec l'OAP sectorielle (article 2.1).`);
  }
  if (z.typezone === "U" || z.typezone === "AUc") return r("favorable", `${nom} : zone constructible, règlement de la zone à respecter.`);
  if (z.typezone === "AUs") {
    if (projet === "maison") return r("defavorable", `${nom} : seules l'adaptation et l'extension de l'existant sont admises (article 2.1).`);
    if (projet === "extension") return r("sous_conditions", `${nom} : extension admise si elle n'exige pas de renforcer les réseaux (article 2.1).`);
    return r("a_verifier", `${nom} : zone fermée à l'urbanisation, constructibilité des lots à vérifier.`);
  }
  if (z.typezone === "A" || z.typezone === "N") {
    const strict = z.libelle === "As" || z.libelle === "Ns";
    if (projet === "maison")
      return r("defavorable", z.typezone === "A" && !strict
        ? `${nom} : maison admise seulement si strictement nécessaire à l'exploitation agricole (article 2.1).`
        : `${nom} : aucun logement neuf admis (article 2.1).`);
    if (projet === "extension")
      return strict
        ? r("defavorable", `${nom} : secteur strict, extension des logements non admise (article 2.1).`)
        : r("sous_conditions", `${nom} : extension ou annexe d'un logement dans la limite d'emprise de l'article 4.4.`);
    return r("a_verifier", `${nom} : division possible, mais les lots ne seront pas constructibles pour du logement.`);
  }
  return r("a_verifier", `${nom} : type de zone non traité.`);
}

// Prescriptions qui couvrent toutes les parcelles des 49 communes (mesure du 29/12/2026, tests/python/test_droit.py) :
// unités de l'OAP paysage et biodiversité (18-05) et secteurs de stationnement (44-00). Comme le règlement de zone,
// elles s'appliquent partout et ne distinguent pas la parcelle : elles restent dans le détail sans abaisser l'avis.
// L'OAP qualité de l'air porte aussi le code 18-05 mais ne couvre que 0,5 % des parcelles : elle compte.
export function regleGenerale(x: Pick<PrescriptionDroit, "typepsc" | "stypepsc" | "libelle">): boolean {
  if (x.typepsc === "44" && x.stypepsc === "00") return true;
  return x.typepsc === "18" && x.stypepsc === "05" && !/qualité de l.air/i.test(x.libelle ?? "");
}

// Le PLUi publie certaines valeurs sans leur objet : « 17m » pour une hauteur, « 3m » pour un recul.
// Le nom vient du libellé CNIG du code, raccourci.
const OBJET_MESURE: Record<string, string> = {
  "39-02": "Hauteur maximale",
  "15-01": "Implantation par rapport aux voies",
  "15-03": "Implantation par rapport aux fonds de parcelle",
};
/** Libellé lisible d'une prescription : « 17m » devient « Hauteur maximale : 17 m ». */
export function libelleLisible(x: Pick<PrescriptionDroit, "typepsc" | "stypepsc" | "libelle" | "libelle_cnig">): string {
  const brut = (x.libelle ?? "").trim();
  const code = `${x.typepsc}-${x.stypepsc}`;
  const mesure = /^(\d+(?:,\d+)?)\s?m$/i.exec(brut);
  if (mesure) return `${OBJET_MESURE[code] ?? x.libelle_cnig ?? code} : ${mesure[1]} m`;
  if (!brut) return x.libelle_cnig ?? code;
  return brut[0].toUpperCase() + brut.slice(1);
}

/** Objets de même code et même libellé, comptés une fois. Le premier est celui qui couvre le plus de la parcelle. */
export interface Groupe<T> { objet: T; nombre: number; objets: T[] }
function regrouper<T>(liste: T[], cle: (x: T) => string, part: (x: T) => number): Groupe<T>[] {
  const groupes = new Map<string, T[]>();
  for (const x of liste) groupes.set(cle(x), [...(groupes.get(cle(x)) ?? []), x]);
  return [...groupes.values()].map((objets) => {
    const tries = [...objets].sort((a, b) => part(b) - part(a));
    return { objet: tries[0], nombre: objets.length, objets: tries };
  });
}
// À libellé égal, l'avis le plus sévère vient de l'objet surfacique le plus étendu : l'avis du groupe est le sien.
export const regrouperPrescriptions = (liste: PrescriptionDroit[]) =>
  regrouper(liste, (x) => `${x.typepsc}-${x.stypepsc}|${x.effet}|${libelleLisible(x)}`, (x) => (x.geom_type === "s" ? 1 + (x.part ?? 0) : 0));
// Les servitudes d'une même catégorie et d'un même type d'assiette ont le même effet. Les PPR distincts restent séparés.
export const regrouperServitudes = (liste: ServitudeDroit[]) =>
  regrouper(liste, (s) => [s.categorie, s.typeass, s.resume, s.protection, s.geometrie_fictive, PPR.has(s.categorie) ? s.nom : ""].join("|"), (s) => s.part);

const partGroupe = (part: number | null, nombre: number) =>
  part == null ? (nombre > 1 ? ` (${nombre} objets)` : "")
    : nombre > 1 ? ` (${nombre} objets, jusqu'à ${pct(part)} de la parcelle)` : ` (${pct(part)} de la parcelle)`;

/** Avis d'une prescription pour un projet. Seuls les effets « interdit » peuvent rendre l'avis défavorable. */
export function avisPrescription(x: PrescriptionDroit, projet: Projet, nombre = 1): Raison | null {
  const lien = lienPage(x.url, x.page);
  const code = `${x.typepsc}-${x.stypepsc}`;
  const nom = libelleLisible(x);
  const entiere = x.geom_type === "s" && (x.part ?? 0) >= PART_ENTIERE;
  const partTxt = partGroupe(x.part, nombre);
  const r = (niveau: Niveau, texte: string): Raison => ({ niveau, bloc: "A", texte, regle: code, lien });
  if (x.effet === "informe") return null;
  if (regleGenerale(x)) return null;
  if (x.geom_type === "s" && (x.part ?? 0) < PART_DECISIVE && x.effet === "interdit")
    return r("sous_conditions", `${nom}${partTxt} : implanter le projet hors de son emprise.`);
  if (x.effet === "interdit") {
    const papa = x.typepsc === "05" && x.stypepsc === "07";
    if (papa) {
      if (projet === "maison") return r("defavorable", `${nom} : constructions de plus de 40 m² de surface de plancher interdites.`);
      if (projet === "extension") return r("sous_conditions", `${nom} : extension limitée à 40 m² de surface de plancher.`);
      return r("sous_conditions", `${nom} : périmètre d'attente, projet à présenter au service instructeur.`);
    }
    if (construit(projet) || projet === "division")
      return entiere
        ? r("defavorable", `${nom}${partTxt} : ${x.resume ?? "construction interdite"}`)
        : r("sous_conditions", `${nom}${partTxt} : implanter le projet hors de son emprise.`);
    if (projet === "cloture") return r("sous_conditions", `${nom}${partTxt} : clôture à accorder avec la réserve ou la protection.`);
    return null;
  }
  // Démolition : seule la protection du patrimoine bâti la concerne directement.
  if (projet === "demolition" && !(x.typepsc === "07" && x.stypepsc === "01")) return null;
  return r("sous_conditions", `${nom}${partTxt} : ${x.resume ?? x.libelle_cnig ?? ""}`);
}

const REGLEMENT = "https://sitdl.lametro.fr/urba_posplu/PLUI_GAM/3_1_Reglement_ecrit/";
/** Lien vers le texte qui fonde le résumé d'une servitude : liste 1A1 ou tome du règlement. */
export function lienServitude(s: ServitudeDroit, listeUrl: string): string | null {
  if (s.document === "T1_1") return lienPage(`${REGLEMENT}T1_1_REGLES_COMMUNES_LEXIQUE.pdf`, s.document_page);
  if (s.document === "T1_3") return lienPage(`${REGLEMENT}T1_3_REGLEMENT_PATRIMOINE.pdf`, s.document_page);
  return lienPage(listeUrl, s.document_page ?? s.page_liste);
}

const PATRIMOINE = new Set(["AC1", "AC2", "AC4"]);
const PPR = new Set(["PM1", "PM3"]);

/**
 * Avis d'une servitude d'utilité publique. L'effet précis est fixé par l'acte : la servitude donne
 * au mieux « sous conditions ». L'enveloppe d'un PPR ne dit pas si l'on peut construire : « à vérifier ».
 */
export function avisServitude(s: ServitudeDroit, projet: Projet, toutes: ServitudeDroit[], listeUrl: string, nombre = 1): Raison | null {
  if (s.geometrie_fictive) return null;
  // Annexe 1A1, d'après l'article L.621-30 du code du patrimoine : pas d'AC1 dans le périmètre du SPR.
  // Seul le périmètre des abords tombe : le monument lui-même reste protégé.
  if (s.categorie === "AC1" && s.typeass === "Périmètre des abords" && toutes.some((t) => t.categorie === "AC4" && t.part >= PART_ENTIERE)) return null;
  if (projet === "demolition" && !PATRIMOINE.has(s.categorie) && !PPR.has(s.categorie)) return null;
  // Plusieurs périmètres d'une catégorie : leurs identifiants n'apprennent rien au lecteur.
  const nom = nombre > 1 ? `${s.categorie} ${s.titre ?? ""}`.trim() : `${s.categorie} ${s.nom ?? s.titre ?? ""}`.trim();
  const partTxt = partGroupe(s.part, nombre).replace("objets", "périmètres");
  const service = s.gestionnaire ? ` Gestionnaire : ${s.gestionnaire}.` : "";
  const r = (niveau: Niveau, texte: string): Raison =>
    ({ niveau, bloc: "B", texte: `${nom}${partTxt} : ${texte}${service}`, regle: s.categorie, lien: lienServitude(s, listeUrl) });
  if (PPR.has(s.categorie)) return r("a_verifier", s.resume ?? "enveloppe d'un plan de prévention des risques.");
  if (s.categorie === "AC2" && s.protection === "inscrit")
    return r("sous_conditions", projet === "demolition"
      ? "site inscrit, démolition soumise à l'avis conforme de l'ABF."
      : "site inscrit, projet soumis à l'avis simple de l'ABF.");
  if (s.categorie === "AC2" && s.protection === "classé")
    return r("sous_conditions", "site classé, travaux modifiant l'état ou l'aspect du site soumis à autorisation spéciale.");
  return r("sous_conditions", s.resume ?? s.titre ?? "servitude, règles fixées par l'acte.");
}

// Types de zone réglementaire des PPRT, libellés par Géorisques (base Gaspar).
const INTERDICTION_PPRT = new Set(["03", "04", "05", "06"]);
const STRICTE_PPRT = new Set(["04", "05", "06"]);

/** Avis d'une zone de PPRT. Le règlement du PPRT fixe la règle exacte : on renvoie vers lui. */
export function avisPprt(z: Risques["pprt"][number], projet: Projet, libelles: Map<string, string>): Raison | null {
  if (projet === "demolition") return null;
  const type = z.typereg ?? "";
  const libelle = libelles.get(type) ?? `type ${type}`;
  const nom = `PPRT, ${z.nom ?? z.codezone ?? "zone"} (${libelle}, ${pct(z.part)} de la parcelle)`;
  const r = (niveau: Niveau, texte: string): Raison => ({ niveau, bloc: "D", texte: `${nom} : ${texte}`, regle: `PPRT ${z.codezone ?? ""}`.trim(), lien: z.urlfic });
  if (!INTERDICTION_PPRT.has(type)) return r("sous_conditions", "règlement du PPRT à respecter.");
  if (z.part < PART_DECISIVE) return r("sous_conditions", "implanter le projet hors de cette zone.");
  if (projet === "maison" || projet === "division")
    return z.part >= PART_ENTIERE ? r("defavorable", "construction nouvelle interdite par le zonage du PPRT.")
      : r("sous_conditions", "implanter le projet hors de cette zone.");
  if (projet === "extension") return r(STRICTE_PPRT.has(type) ? "defavorable" : "a_verifier", "extension à confronter au règlement du PPRT.");
  return r("a_verifier", "clôture à confronter au règlement du PPRT.");
}

interface ReglePprn { niveau: Niveau; texte: string; page: number }
const ISERE_AMONT = "38DDT20040028";
const DRAC_AVAL = "38DDT20190003";
const MEYLAN = "38DDT20060002";

/**
 * Règle d'une zone de PPRN pour un projet, lue dans le règlement en vigueur du plan (page du PDF).
 * La démolition seule n'est un projet dans aucun des trois règlements : pas de règle.
 */
export function reglePprn(gaspar: string, code: string, typereg: string, projet: Projet): ReglePprn | null {
  if (projet === "demolition") return null;
  const r = (niveau: Niveau, texte: string, page: number): ReglePprn => ({ niveau, texte, page });
  const nouveau = projet === "maison" || projet === "division";
  if (gaspar === ISERE_AMONT) {
    if (typereg === "02") {
      const page = code === "Bi3" ? 44 : 39;
      return projet === "cloture" ? r("sous_conditions", "clôture admise, sans remblaiement.", page)
        : r("sous_conditions", "projet admis sous les prescriptions de la zone.", page);
    }
    if (typereg !== "03") return r("a_verifier", "zone à lire au règlement.", 14);
    const page = code.startsWith("RIs") ? 19 : code === "RIa" ? 24 : code === "RIn" ? 28 : code.startsWith("BIu") ? 32 : 15;
    if (nouveau) return r("defavorable", "« sont interdits, à l'exception de ceux admis à l'article 2, tous les projets nouveaux ».", page);
    if (projet === "extension")
      return code.startsWith("BIu") ? r("sous_conditions", "seules les extensions verticales de logements existants sont admises.", page + 1)
        : r("sous_conditions", "seules les extensions limitées rendues nécessaires par une mise aux normes sont admises.", page + 1);
    return r("sous_conditions", "clôture à fils superposés, poteaux sans fondation, sans remblaiement.", page + 1);
  }
  if (gaspar === DRAC_AVAL) {
    if (code.startsWith("Bc")) {
      const page = code === "Bc0" ? 130 : code === "Bc3" || code === "Bc4" ? 91 : 114;
      return r("sous_conditions", projet === "cloture" ? "clôture admise sous les prescriptions de la zone." : "projet admis sous les prescriptions de la zone.", page);
    }
    if (code === "RC5" || code === "RCn4") {
      if (nouveau) return r("defavorable", "constructions à usage d'habitation interdites.", 28);
      if (projet === "extension") return r("defavorable", "extensions interdites, sauf celles des projets admis dans la zone, qui n'admet aucun logement.", 36);
      return r("sous_conditions", "clôture admise sous prescriptions.", 29);
    }
    if (/^RCn[123]$/.test(code)) {
      if (nouveau) return r("defavorable", "constructions à usage d'habitation interdites.", 43);
      if (projet === "extension")
        return r("sous_conditions", code === "RCn3" ? "seules les extensions verticales de logements sont admises." : "seules les extensions verticales sont admises.", 54);
      return r("sous_conditions", "clôture admise sous prescriptions.", 44);
    }
    if (code === "RCu3" || code === "RCu4") {
      if (nouveau) return r("defavorable", "habitation interdite, sauf opération de renouvellement urbain réduisant la vulnérabilité ou reconstruction (articles 3.1 et 3.2).", 63);
      if (projet === "extension")
        return code === "RCu3" ? r("sous_conditions", "seules les extensions verticales de logements sont admises.", 81)
          : r("defavorable", "extensions verticales réservées aux biens de classe de vulnérabilité 1 et 2 ; un logement est de classe 4.", 81);
      return r("sous_conditions", "clôture admise sous prescriptions.", 65);
    }
    return r("a_verifier", "zone à lire au règlement.", 27);
  }
  if (gaspar === MEYLAN) {
    if (typereg === "02") return r("sous_conditions", projet === "cloture" ? "clôture admise sous les prescriptions de la zone." : "projet admis sous les prescriptions de la zone.", 13);
    if (typereg !== "03") return r("a_verifier", "prescriptions hors zone d'aléa, à lire au règlement.", 13);
    const tete = code.split(",")[0].trim();
    // BT3 : constructible après des travaux collectifs prescrits par le PPR. Leur réalisation n'est pas publiée.
    if (tete === "BT3" || tete === "BT")
      return r("a_verifier", "zone violette, constructible seulement après des travaux de protection collectifs dont la réalisation n'est pas publiée.", 19);
    if (nouveau) return r("defavorable", "construction interdite, sauf exceptions de l'article 4 du titre I.", 11);
    if (projet === "extension") return r("sous_conditions", "seules les extensions limitées rendues nécessaires par une mise aux normes sont admises (titre I, article 4 b).", 11);
    return r("a_verifier", "clôture absente des exceptions de l'article 4 du titre I : à confirmer avec le service instructeur.", 11);
  }
  return null;
}

/**
 * Avis des PPRN dont la DDT publie le zonage. Un seul régime dans la parcelle et à moins de la tolérance
 * autour : sa règle s'applique. Plusieurs régimes : une limite peut traverser la parcelle, « à vérifier ».
 */
export function avisPprn(f: FaitsDroit, projet: Projet): Raison[] {
  if (projet === "demolition") return [];
  const lignes = f.risques?.pprn ?? [];
  const out: Raison[] = [];
  const source = " Zonage vectoriel publié par la DDT de l'Isère ; seul le plan approuvé fait foi.";
  for (const gaspar of [...new Set(lignes.map((z) => z.id_gaspar))]) {
    const zs = lignes.filter((z) => z.id_gaspar === gaspar && z.present);
    if (!zs.length) continue;
    const plan = zs[0];
    const tol = `${plan.tolerance_m.toLocaleString("fr-FR")} m`;
    if (zs.length > 1) {
      const nom = (z: ZonePprn) => (z.typereg === "00" ? "hors zone" : `zone ${z.codes}`);
      const detail = zs.map((z) => (z.part >= 0.01 ? `${nom(z)} (${pct(z.part)})` : `${nom(z)} à moins de ${tol}`)).join(", ");
      out.push({ niveau: "a_verifier", bloc: "D", regle: `PPRN ${plan.libelle}`, lien: plan.reglement,
        texte: `${plan.libelle}, parcelle en limite de zone : ${detail}. La limite est lue à ${tol} près : la zone se lit sur le plan au droit du projet.${source}` });
      continue;
    }
    const z = zs[0];
    if (z.typereg === "00" || !z.codes) continue;
    const regles = z.codes.split(" ; ").map((c) => reglePprn(gaspar, c.trim(), z.typereg, projet)).filter((x): x is ReglePprn => !!x);
    if (!regles.length) continue;
    const pire_ = regles.reduce((a, b) => (RANG[b.niveau] > RANG[a.niveau] ? b : a));
    out.push({ niveau: pire_.niveau, bloc: "D", regle: `PPRN ${z.codes}`, lien: lienPage(plan.reglement, pire_.page),
      texte: `${plan.libelle}, zone ${z.codes} : ${pire_.texte}${source}` });
  }
  return out;
}

export function avisRisques(f: FaitsDroit, projet: Projet): Raison[] {
  const r = f.risques;
  if (!r) return [];
  const libelles = new Map(r.ppr.filter((p) => p.famille === "PPRT").flatMap((p) => p.types.map((t) => [t.code, t.libelle] as [string, string])));
  const out = r.pprt.map((z) => avisPprt(z, projet, libelles)).filter((x): x is Raison => !!x);
  out.push(...avisPprn(f, projet));
  if (projet !== "demolition" && projet !== "cloture")
    // Géorisques publie parfois un même secteur en plusieurs objets de même nom.
    for (const { objet: s, nombre } of regrouper(r.sis, (s) => s.nom ?? s.id_inventaire, (s) => s.part))
      out.push({ niveau: "a_verifier", bloc: "D", regle: "SIS",
        texte: `Secteur d'information sur les sols ${s.nom ?? s.id_inventaire}${partGroupe(s.part, nombre)} : état du sol à vérifier avec le service instructeur.` });
  return out;
}

/** Exemple chiffré de taxe d'aménagement : maison de 120 m² en résidence principale, sans stationnement ni piscine. */
export function exempleTaxe(r: Risques, surface = 120): { base: number; communal: number; departemental: number } | null {
  const t = r.taxe;
  if (!t || t.taux_communal == null || t.taux_departemental == null) return null;
  const v = r.valeur_forfaitaire.euros_m2;
  // Abattement de 50 % sur les 100 premiers m² d'une résidence principale (service-public.gouv.fr, fiche F23263).
  const base = Math.min(surface, 100) * v * 0.5 + Math.max(surface - 100, 0) * v;
  return { base, communal: Math.round((base * t.taux_communal) / 100), departemental: Math.round((base * t.taux_departemental) / 100) };
}

const pire = (a: Niveau, b: Niveau): Niveau => (RANG[b] > RANG[a] ? b : a);

/** Combine les zones : une parcelle sur deux zones peut accueillir le projet dans la plus favorable. */
function avisZones(zones: ZoneDroit[], projet: Projet): Raison[] {
  const decisives = zones.filter((z) => z.part >= PART_DECISIVE);
  if (!decisives.length) return [{ niveau: "a_verifier", bloc: "A", texte: "Aucune zone du PLUi trouvée sur la parcelle." }];
  const avis = decisives.map((z) => ({ z, r: avisZone(z, projet) }));
  const couvre = decisives.reduce((s, z) => s + z.part, 0);
  const out = avis.map((a) => ({ ...a.r, texte: decisives.length > 1 ? `${pct(a.z.part)} en ${a.r.texte}` : a.r.texte }));
  const bonnes = avis.filter((a) => a.r.niveau === "favorable" || a.r.niveau === "sous_conditions");
  if (bonnes.length && bonnes.length < avis.length) {
    // Le projet peut se placer dans la partie constructible : l'avis défavorable d'une autre zone devient une condition.
    const meilleure = bonnes.sort((a, b) => b.z.part - a.z.part)[0];
    for (const o of out) if (o.niveau === "defavorable" || o.niveau === "a_verifier") o.niveau = "sous_conditions";
    out.push({ niveau: "sous_conditions", bloc: "A", texte: `Parcelle sur ${decisives.length} zones : implanter le projet dans la partie en zone ${meilleure.z.libelle}.` });
  }
  if (couvre < 0.95) out.push({ niveau: "a_verifier", bloc: "A", texte: `Le zonage ne couvre que ${pct(couvre)} de la parcelle.` });
  return out;
}

export function evaluer(f: FaitsDroit, projet: Projet): Avis {
  const raisons: Raison[] = [...avisZones(f.regles.zones, projet)];
  for (const g of regrouperPrescriptions(f.regles.prescriptions)) {
    const r = avisPrescription(g.objet, projet, g.nombre);
    if (r) raisons.push(r);
  }
  const sup = f.servitudes;
  // Enveloppe PM1 d'un plan dont le zonage est chargé : la zone de la parcelle (bloc D) la remplace.
  const zonees = new Set((f.risques?.pprn ?? []).map((z) => z.idsup));
  const touchees = (sup?.touchees ?? []).filter((s) => !(PPR.has(s.categorie) && s.idsup && zonees.has(s.idsup)));
  if (sup) for (const g of regrouperServitudes(touchees)) {
    const r = avisServitude(g.objet, projet, touchees, sup.liste_url, g.nombre);
    if (r) raisons.push(r);
  }
  raisons.push(...avisRisques(f, projet));
  const niveau = raisons.reduce<Niveau>((n, r) => pire(n, r.niveau), "favorable");
  raisons.sort((a, b) => RANG[b.niveau] - RANG[a.niveau]);
  return { niveau, raisons };
}

/** Les trois raisons qui pèsent le plus sur l'avis, la plus sévère en premier. */
export const pointsDecisifs = (a: Avis) => a.raisons.slice(0, 3);

/**
 * Ce que les données publiées ne tranchent pas : raisons « à vérifier » hors points décisifs,
 * servitudes sans périmètre, géométries fictives et droits de préemption que l'atlas ne tranche pas.
 */
export function resteAVerifier(f: FaitsDroit, a: Avis): string[] {
  const decisifs = new Set(pointsDecisifs(a));
  const out = a.raisons.filter((r) => r.niveau === "a_verifier" && !decisifs.has(r)).map((r) => r.texte);
  const sup = f.servitudes;
  if (sup) {
    for (const g of regrouperServitudes(sup.touchees.filter((s) => s.geometrie_fictive)))
      out.push(`${g.objet.categorie} ${g.objet.titre ?? ""} : périmètre publié sous une géométrie fictive, emprise réelle à vérifier.`.replace(/ +:/, " :"));
    if (sup.absentes.length)
      out.push(`Servitudes citées pour la commune sans périmètre publié (${sup.absentes.map((s) => s.code).join(", ")}) : plans de l'annexe 1B à consulter.`);
  }
  for (const s of f.preemption?.statuts ?? [])
    if (s.statut === "à vérifier") out.push(`${s.type.toUpperCase()} : statut à lire sur l'atlas des droits de préemption (bloc C).`);
  return out;
}

const memoJson = new Map<string, Promise<unknown>>();
function json<T>(url: string, introuvable: string): Promise<T> {
  if (!memoJson.has(url)) {
    memoJson.set(url, fetch(url).then((r) => {
      if (r.status === 404) throw new Error(introuvable);
      if (!r.ok) throw new Error(`Erreur ${r.status} du service.`);
      // Un serveur de page unique répond 200 avec sa page HTML pour un fichier absent.
      if (!(r.headers.get("content-type") ?? "").includes("json")) throw new Error(introuvable);
      return r.json();
    }).catch((e) => { memoJson.delete(url); throw e; }));
  }
  return memoJson.get(url) as Promise<T>;
}

type Compacte = Record<string, unknown>;
// Démo : etl/python/demo.py écrit les parties communes une fois par commune, et chaque objet répété
// une fois par section (clé « $ »). Cette fonction refait la fiche telle que l'API la rend.
export function refaireFiche(commune: Record<string, unknown>, objets: Compacte[], p: Compacte): FaitsDroit {
  const f = structuredClone(p) as Record<string, Record<string, unknown>>;
  for (const [chemin, valeur] of Object.entries(commune)) {
    const cles = chemin.split("/");
    let parent: Record<string, unknown> = f;
    for (const c of cles.slice(0, -1)) {
      if (parent[c] == null) parent[c] = {};
      parent = parent[c] as Record<string, unknown>;
    }
    if (!(cles[cles.length - 1] in parent)) parent[cles[cles.length - 1]] = structuredClone(valeur);
  }
  for (const [a, b] of [["regles", "zones"], ["regles", "prescriptions"], ["servitudes", "touchees"], ["risques", "pprn"]]) {
    const liste = f[a]?.[b] as Compacte[] | undefined;
    if (liste) f[a][b] = liste.map(({ $, ...mesures }) => ({ ...objets[$ as number], ...mesures }));
  }
  return f as unknown as FaitsDroit;
}

const HORS_PILOTES = "Démo : cette commune n'a pas de fiche en ligne. Toutes les fiches existent en mode complet.";
const HORS_MODIFIEES = "Démo : hors des trois communes pilotes, seules les parcelles dont la règle a changé ont une fiche. "
  + "Toutes les fiches existent en mode complet.";
// Communes de la démo, écrites par etl/python/demo.py : commune entière (pilotes) ou parcelles modifiées seulement.
export type PerimetreDemo = Record<string, { perimetre: "commune" | "parcelles_modifiees"; parcelles: number }>;
export const communesDemo = () => json<PerimetreDemo>(`${DEMO}/droit/communes.json`, "Liste des communes de la démo absente.");

export async function faitsDroit(idu: string): Promise<FaitsDroit> {
  if (MODE !== "demo") return json<FaitsDroit>(`${API}/droit/parcelles/${idu}`, "Parcelle inconnue.");
  const insee = idu.slice(0, 5);
  // Vérifier avant de lire : l'hébergeur rend parfois une page HTML au lieu d'une erreur 404.
  const perimetre = (await communesDemo())[insee];
  if (!perimetre) throw new Error(HORS_PILOTES);
  const absente = perimetre.perimetre === "commune" ? "Parcelle absente du cadastre chargé pour la démo." : HORS_MODIFIEES;
  // Hors pilotes, seules les parcelles à règle changée ont un fichier : la liste de la commune évite une requête vaine.
  if (perimetre.perimetre === "parcelles_modifiees"
    && !(await evolutionCommune(insee)).parcelles.some((x) => x.idu === idu && x.change_regle)) throw new Error(absente);
  const [commune, section] = await Promise.all([
    json<Record<string, unknown>>(`${DEMO}/droit/${insee}/commune.json`, HORS_PILOTES),
    json<{ objets: Compacte[]; parcelles: Record<string, Compacte> }>(`${DEMO}/droit/${insee}/${idu.slice(5, 10)}.json`, absente),
  ]);
  const p = section.parcelles[idu];
  if (!p) throw new Error(absente);
  return refaireFiche(commune, section.objets, p);
}

// Bloc E : formalité d'urbanisme du projet. Seuils lus sur service-public.gouv.fr (DILA) et dans le tome 1.3 du PLUi.
// Les articles cités sont ceux que ces pages citent ; ils n'ont pas été relus sur Légifrance (bloqué aux lectures automatiques).
const SP = "https://www.service-public.gouv.fr/particuliers/vosdroits/";
export interface Formalite { titre: string; regles: string[]; articles: string[]; sources: { libelle: string; url: string }[]; abf: string | null }

export function formalite(f: FaitsDroit, projet: Projet): Formalite {
  const zoneU = f.regles.zones.filter((z) => z.typezone === "U").reduce((s, z) => s + z.part, 0);
  const sup = (f.servitudes?.touchees ?? []).filter((s) => !s.geometrie_fictive);
  const spr = sup.some((s) => s.categorie === "AC4" && s.part >= PART_ENTIERE);
  const abords = sup.some((s) => s.categorie === "AC1" && !(spr && s.typeass === "Périmètre des abords"));
  const site = sup.find((s) => s.categorie === "AC2");
  const protege = spr || abords || !!site || sup.some((s) => s.categorie === "AC4");
  const patrimoine = f.regles.prescriptions.some((x) => x.typepsc === "07" && x.stypepsc === "01");
  const T1_3 = `${REGLEMENT}T1_3_REGLEMENT_PATRIMOINE.pdf`;
  const avisSite = site?.protection === "inscrit"
    ? (projet === "demolition" ? "Site inscrit : démolition soumise à l'avis conforme de l'ABF (tome 1.3, page 45)." : "Site inscrit : projet soumis à l'avis simple de l'ABF (tome 1.3, page 45).") : null;
  const secteur = abords || sup.some((s) => s.categorie === "AC4") || (!!site && site.protection !== "inscrit")
    ? "Secteur protégé (abords de monument, SPR ou site) : dossier en 3 exemplaires de plus, délai allongé d'un mois. Consultation de l'ABF à confirmer auprès du service instructeur." : null;
  const abf = !protege ? null : [avisSite, secteur].filter(Boolean).join(" ");
  switch (projet) {
    case "maison":
      return { titre: "Permis de construire", abf, articles: ["R*431-2 (recours à l'architecte)"],
        regles: ["Construction de plus de 20 m² : permis de construire.", "Surface de plancher de plus de 150 m² : plans établis par un architecte."],
        sources: [{ libelle: "Permis de construire (F1986)", url: `${SP}F1986` }, { libelle: "Recours à l'architecte (F20568)", url: `${SP}F20568` }] };
    case "extension":
      return { titre: zoneU >= 0.5 ? "Déclaration préalable ou permis de construire, selon la surface créée" : "Déclaration préalable jusqu'à 20 m², permis de construire au-delà", abf, articles: [],
        regles: zoneU >= 0.5
          ? ["Parcelle en zone urbaine du PLUi.", "Jusqu'à 20 m² : déclaration préalable.",
             "De 20 à 40 m² : déclaration préalable si le total reste sous 150 m², sinon permis de construire et architecte.",
             "Plus de 40 m² : permis de construire."]
          : ["Parcelle hors zone urbaine du PLUi.", "Jusqu'à 20 m² : déclaration préalable.", "Plus de 20 m² : permis de construire."],
        sources: [{ libelle: "Agrandir une construction (F36777)", url: `${SP}F36777` }] };
    case "division":
      return { titre: "Déclaration préalable ou permis d'aménager", abf, articles: ["L115-3", "R*421-19", "R*421-23"],
        regles: ["Détacher un ou plusieurs lots en vue de construire : déclaration préalable.",
          "Lotissement avec voies ou espaces communs : permis d'aménager.",
          ...(protege ? ["Secteur protégé : la règle a changé le 28/09/2026 et la fiche officielle est en cours de mise à jour. À vérifier."] : [])],
        sources: [{ libelle: "Diviser un terrain (F37932)", url: `${SP}F37932` }] };
    case "demolition":
      return patrimoine
        ? { titre: "Permis de démolir", abf, articles: ["R.421-23 h", "R.421-28 e"],
            regles: ["Élément de patrimoine bâti protégé par le PLUi : démolition totale ou partielle précédée d'un permis de démolir."],
            sources: [{ libelle: "PLUi, tome 1.3, pages 7 et 12", url: `${T1_3}#page=12` }] }
        : { titre: "À vérifier en mairie", abf, articles: [],
            regles: ["Aucun élément de patrimoine protégé par le PLUi sur la parcelle.", "Le permis de démolir dépend aussi des protections et des décisions de la commune."],
            sources: [{ libelle: "PLUi, tome 1.3, page 7", url: `${T1_3}#page=7` }] };
    case "cloture":
      return { titre: protege ? "Déclaration préalable" : "En principe aucune formalité, à vérifier", abf, articles: [],
        regles: ["En principe, pas de formalité pour un mur de clôture.",
          "Déclaration préalable en secteur protégé, dans un secteur délimité par le PLU, ou si la commune l'impose.",
          "Mur de 2 m ou plus : déclaration préalable."],
        sources: [{ libelle: "Construire une clôture (F3131)", url: `${SP}F3131` }] };
  }
}

// Bloc F : changements du PLUi entre deux versions déposées. Ils informent et ne changent pas l'avis :
// l'avis porte déjà sur la version en vigueur.
export type NatureChangement = "zone" | "ajout" | "suppression" | "extension" | "réduction" | "libellé" | "correction" | "pièce";
export interface Changement {
  nature: NatureChangement; typepsc: string | null; stypepsc: string | null; objet: string; avant: string | null; apres: string | null;
  part_ecart: number | null; en_limite: boolean; consequence: string; effet: Effet | null; libelle_cnig: string | null;
}
export interface Evolution { versions: { avant: string; apres: string }; changements: Changement[] }
export interface EvolutionCommune {
  insee: string; versions: { avant: string; apres: string };
  parcelles: { idu: string; natures: NatureChangement[]; change_regle: boolean; change_regle_net: boolean }[];
}

/** Changements qui touchent la règle, hors corrections d'écriture et liens. */
export const changementsDeRegle = (e?: Evolution) => (e?.changements ?? []).filter((c) => c.nature !== "correction" && c.nature !== "pièce");

export function evolutionCommune(insee: string): Promise<EvolutionCommune> {
  return json<EvolutionCommune>(MODE === "demo" ? `${DEMO}/droit/${insee}/evolution.json` : `${API}/droit/communes/${insee}/evolution`,
    HORS_PILOTES);
}
