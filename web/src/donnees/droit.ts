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
export interface FaitsDroit {
  parcelle: { idu: string; insee: string; commune: string; section: string; numero: string; contenance: number | null; surface_m2: number; bbox: BBox; geometrie?: Geometry };
  regles: { zones: ZoneDroit[]; prescriptions: PrescriptionDroit[]; document: { idurba: string; datappro: string; nomproc: string | null } | null };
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

/** Avis d'une prescription pour un projet. Seuls les effets « interdit » peuvent rendre l'avis défavorable. */
export function avisPrescription(x: PrescriptionDroit, projet: Projet): Raison | null {
  const lien = lienPage(x.url, x.page);
  const code = `${x.typepsc}-${x.stypepsc}`;
  const nom = x.libelle || x.libelle_cnig || code;
  const entiere = x.geom_type === "s" && (x.part ?? 0) >= PART_ENTIERE;
  const partTxt = x.part != null ? ` (${pct(x.part)} de la parcelle)` : "";
  const r = (niveau: Niveau, texte: string): Raison => ({ niveau, bloc: "A", texte, regle: code, lien });
  if (x.effet === "informe") return null;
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
  for (const x of f.regles.prescriptions) {
    const r = avisPrescription(x, projet);
    if (r) raisons.push(r);
  }
  const niveau = raisons.reduce<Niveau>((n, r) => pire(n, r.niveau), "favorable");
  raisons.sort((a, b) => RANG[b.niveau] - RANG[a.niveau]);
  return { niveau, raisons };
}

const memo = new Map<string, Promise<FaitsDroit>>();
export function faitsDroit(idu: string): Promise<FaitsDroit> {
  const url = MODE === "demo" ? `${DEMO}/droit/${idu.slice(0, 5)}/${idu}.json` : `${API}/droit/parcelles/${idu}`;
  if (!memo.has(url)) {
    memo.set(url, fetch(url).then((r) => {
      if (r.status === 404) throw new Error(MODE === "demo"
        ? "Parcelle hors des trois communes pilotes : la fiche n'existe qu'en mode complet."
        : "Parcelle inconnue.");
      if (!r.ok) throw new Error(`Erreur ${r.status} du service.`);
      return r.json() as Promise<FaitsDroit>;
    }).catch((e) => { memo.delete(url); throw e; }));
  }
  return memo.get(url)!;
}
