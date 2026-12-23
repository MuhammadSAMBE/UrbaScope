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
};

const IDU = /^\d{5}[0-9A-Z]{3}[0-9A-Z]{2}\d{4}$/;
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
  return "#" + p.toString().replace(/%2C/g, ",");
}
