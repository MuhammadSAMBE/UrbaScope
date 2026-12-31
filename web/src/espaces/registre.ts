// Espaces de l'interface, regroupés en quatre rubriques de menu. L'accueil s'ouvre par le nom UrbaScope.
// Les identifiants d'espace restent ceux des liens déjà publiés.
// « demo » indique si l'espace marche dans la démo statique, sans API.
export interface Espace { id: string; titre: string; demo: boolean }
export interface Rubrique { id: string; titre: string; espaces: string[] }

export const ESPACES: Espace[] = [
  { id: "accueil", titre: "Accueil", demo: true },
  { id: "memoire", titre: "Mémoire du PLUi", demo: true },
  { id: "droit", titre: "Fiche parcelle", demo: true },
  { id: "explorateur", titre: "Explorateur du zonage", demo: true },
  { id: "controle", titre: "Contrôle CNIG", demo: true },
  { id: "foncier", titre: "Foncier", demo: true },
  { id: "ads", titre: "Autorisations", demo: true },
  { id: "sobriete", titre: "Sobriété foncière", demo: true },
];

export const RUBRIQUES: Rubrique[] = [
  { id: "memoire", titre: "Mémoire du PLUi", espaces: ["memoire"] },
  { id: "parcelle", titre: "Parcelle", espaces: ["droit", "explorateur"] },
  { id: "cnig", titre: "Qualité CNIG", espaces: ["controle"] },
  { id: "territoire", titre: "Territoire", espaces: ["foncier", "ads", "sobriete"] },
];

export const rubriqueDe = (espace: string): Rubrique | undefined => RUBRIQUES.find((r) => r.espaces.includes(espace));
