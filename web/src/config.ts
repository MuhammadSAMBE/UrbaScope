// Deux modes : « complet » (API et Martin en local) et « demo » (fichiers statiques).
export const MODE: "complet" | "demo" = import.meta.env.VITE_MODE === "demo" ? "demo" : "complet";
export const API = import.meta.env.VITE_API ?? "http://127.0.0.1:8710";
export const TUILES = import.meta.env.VITE_TUILES ?? "http://127.0.0.1:8711";
export const BASE = import.meta.env.BASE_URL;
export const DEMO = `${BASE}demo`;

export const MENTION =
  "Document d'information sans valeur juridique. Seul le document approuvé par la collectivité fait foi.";

export const CENTRE_METRO: [number, number] = [5.75, 45.17];
export const GEOCODEUR = "https://data.geopf.fr/geocodage/search";
