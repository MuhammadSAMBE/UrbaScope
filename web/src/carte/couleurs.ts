// Couleurs du zonage : fichier ZONE_URBA.qml du CNIG (dépôt cnigfr/DDU-SG5-SYMBOLISATION).
export const ZONES_CNIG: Record<string, string> = {
  U: "rgb(176,0,6)",
  AUc: "rgb(212,0,6)",
  AUs: "rgb(232,135,102)",
  A: "rgb(255,240,0)",
  N: "rgb(35,166,0)",
};

// Palette Okabe-Ito : distingue les cinq types pour les principales formes de daltonisme.
export const ZONES_DALTONIEN: Record<string, string> = {
  U: "#D55E00",
  AUc: "#CC79A7",
  AUs: "#E69F00",
  A: "#F0E442",
  N: "#009E73",
};

export const LIBELLES_TYPEZONE: Record<string, string> = {
  U: "Urbaine",
  AUc: "À urbaniser",
  AUs: "À urbaniser bloquée",
  A: "Agricole",
  N: "Naturelle et forestière",
};

export function expressionCouleurZone(palette: "cnig" | "daltonien"): unknown[] {
  const p = palette === "cnig" ? ZONES_CNIG : ZONES_DALTONIEN;
  return ["match", ["get", "typezone"], ...Object.entries(p).flat(), "#888888"];
}

// Familles de prescriptions, regroupées d'après les codes CNIG présents dans le PLUi.
// Palette qualitative de Paul Tol (« bright »), lisible par les daltoniens.
export const FAMILLES_PSC: { codes: string[]; libelle: string; couleur: string }[] = [
  { codes: ["01"], libelle: "Espaces boisés classés (01)", couleur: "#228833" },
  { codes: ["07", "25"], libelle: "Patrimoine, paysage, continuités écologiques (07, 25)", couleur: "#66CCEE" },
  { codes: ["05"], libelle: "Emplacements réservés (05)", couleur: "#4477AA" },
  { codes: ["02"], libelle: "Limitations de constructibilité, risques (02)", couleur: "#EE6677" },
  { codes: ["18"], libelle: "Orientations d'aménagement et de programmation (18)", couleur: "#AA3377" },
  { codes: ["17", "22", "29"], libelle: "Mixité sociale, diversité commerciale, densité (17, 22, 29)", couleur: "#CCBB44" },
  { codes: ["15", "37", "39", "42"], libelle: "Implantation, hauteur, rez-de-chaussée, biotope (15, 37, 39, 42)", couleur: "#555555" },
];
export const COULEUR_PSC_AUTRE = "#BBBBBB";

export function expressionCouleurPsc(): unknown[] {
  const branches: unknown[] = [];
  for (const f of FAMILLES_PSC) branches.push(["in", ["get", "typepsc"], ["literal", f.codes]], f.couleur);
  return ["case", ...branches, COULEUR_PSC_AUTRE];
}
