// L'état de la vue tient dans le fragment d'URL : un lien copié rouvre la même carte.
export interface EtatVue {
  espace: string;
  lon: number;
  lat: number;
  zoom: number;
  couches: string[];
  opacite: number;
  typezones: string[];
  commune: string | null;
  idu: string | null;
  palette: "cnig" | "daltonien";
  // Espace 2 : jeu contrôlé, filtres de règle et de gravité, onglet.
  jeu: "plui" | "migration" | "test_erreurs";
  regle: string | null;
  gravite: string | null;
  onglet: string;
  // Espace 3 : typologie DVF, année, paramètres du potentiel (surface, bâti, pente, zones, exclusions).
  typologie: string;
  annee: number | null;
  potentiel: string | null;
  // Fiche parcelle : projet simple évalué.
  projet: string;
  // Mémoire du PLUi : les deux versions comparées (AAAAMMJJ). Vide : de la première à la dernière.
  avant: string | null;
  apres: string | null;
}

export const ETAT_DEFAUT: EtatVue = {
  espace: "accueil",
  lon: 5.75,
  lat: 45.17,
  zoom: 11,
  couches: ["zonage"],
  opacite: 35,
  typezones: ["U", "AUc", "AUs", "A", "N"],
  commune: null,
  idu: null,
  palette: "cnig",
  jeu: "plui",
  regle: null,
  gravite: null,
  onglet: "anomalies",
  typologie: "appartement_ancien",
  annee: null,
  potentiel: null,
  projet: "maison",
  avant: null,
  apres: null,
};

const JEUX = ["plui", "migration", "test_erreurs"] as const;
const GRAVITES = ["bloquant", "majeur", "mineur", "information"];
const TYPOLOGIES = ["appartement_ancien", "appartement_neuf", "maison", "terrain_a_batir"];
const PROJETS = ["maison", "extension", "division", "demolition", "cloture"];

const IDU = /^\d{5}[0-9A-Z]{3}[0-9A-Z]{2}\d{4}$/;
const VERSION = /^20\d{6}$/;
const borne = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function lireEtat(fragment: string, defaut: EtatVue = ETAT_DEFAUT): EtatVue {
  const p = new URLSearchParams(fragment.replace(/^#/, ""));
  const nombre = (cle: string, d: number) => {
    const v = Number(p.get(cle));
    return p.has(cle) && Number.isFinite(v) ? v : d;
  };
  const liste = (cle: string, d: string[]) => (p.has(cle) ? (p.get(cle) ?? "").split(",").filter(Boolean) : d);
  const idu = p.get("idu");
  const commune = p.get("commune");
  return {
    espace: p.get("espace") ?? defaut.espace,
    lon: borne(nombre("lon", defaut.lon), -180, 180),
    lat: borne(nombre("lat", defaut.lat), -85, 85),
    zoom: borne(nombre("z", defaut.zoom), 0, 20),
    couches: liste("couches", defaut.couches),
    opacite: borne(Math.round(nombre("op", defaut.opacite)), 0, 100),
    typezones: liste("tz", defaut.typezones),
    commune: commune && /^\d{5}$/.test(commune) ? commune : null,
    idu: idu && IDU.test(idu) ? idu : null,
    palette: p.get("pal") === "daltonien" ? "daltonien" : "cnig",
    jeu: (JEUX as readonly string[]).includes(p.get("jeu") ?? "") ? (p.get("jeu") as EtatVue["jeu"]) : defaut.jeu,
    regle: /^[A-Z][0-9]{2}$/.test(p.get("regle") ?? "") ? p.get("regle") : null,
    gravite: GRAVITES.includes(p.get("grav") ?? "") ? p.get("grav") : null,
    onglet: /^[a-z]{3,16}$/.test(p.get("onglet") ?? "") ? (p.get("onglet") as string) : defaut.onglet,
    typologie: TYPOLOGIES.includes(p.get("typo") ?? "") ? (p.get("typo") as string) : defaut.typologie,
    annee: /^20[0-9]{2}$/.test(p.get("an") ?? "") ? Number(p.get("an")) : null,
    potentiel: /^[0-9]{1,5},[0-9]{1,2},[0-9]{1,3},[0-9]{1,2},[A-Za-z.]*,[a-z_.]*$/.test(p.get("pf") ?? "") ? p.get("pf") : null,
    projet: PROJETS.includes(p.get("projet") ?? "") ? (p.get("projet") as string) : defaut.projet,
    avant: VERSION.test(p.get("avant") ?? "") ? p.get("avant") : null,
    apres: VERSION.test(p.get("apres") ?? "") ? p.get("apres") : null,
  };
}

export function ecrireEtat(e: EtatVue): string {
  const p = new URLSearchParams();
  p.set("espace", e.espace);
  p.set("lon", e.lon.toFixed(5));
  p.set("lat", e.lat.toFixed(5));
  p.set("z", e.zoom.toFixed(2));
  p.set("couches", e.couches.join(","));
  p.set("op", String(e.opacite));
  p.set("tz", e.typezones.join(","));
  if (e.commune) p.set("commune", e.commune);
  if (e.idu) p.set("idu", e.idu);
  if (e.palette !== "cnig") p.set("pal", e.palette);
  if (e.espace === "controle") {
    p.set("jeu", e.jeu);
    if (e.regle) p.set("regle", e.regle);
    if (e.gravite) p.set("grav", e.gravite);
    if (e.onglet !== "anomalies") p.set("onglet", e.onglet);
  }
  if (e.espace === "sobriete" && e.onglet !== "anomalies") p.set("onglet", e.onglet);
  if (e.espace === "ads") {
    if (e.onglet !== "anomalies") p.set("onglet", e.onglet);
    if (e.annee) p.set("an", String(e.annee));
  }
  if (e.espace === "droit" && e.projet !== "maison") p.set("projet", e.projet);
  if (e.espace === "memoire") {
    if (e.avant) p.set("avant", e.avant);
    if (e.apres) p.set("apres", e.apres);
  }
  if (e.espace === "foncier") {
    if (e.onglet !== "anomalies") p.set("onglet", e.onglet);
    p.set("typo", e.typologie);
    if (e.annee) p.set("an", String(e.annee));
    if (e.potentiel) p.set("pf", e.potentiel);
  }
  return "#" + p.toString().replace(/%2C/g, ",");
}
