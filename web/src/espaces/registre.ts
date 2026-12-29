// Espaces de l'interface. Le menu ne montre que les espaces terminés et testés ; la suite prévue est dans le README.
// « demo » indique si l'espace marche dans la démo statique, sans API.
export interface Espace { id: string; titre: string; demo: boolean }

export const ESPACES: Espace[] = [
  { id: "accueil", titre: "Accueil", demo: true },
  { id: "droit", titre: "Fiche parcelle, droit de l'urbanisme", demo: true },
  { id: "explorateur", titre: "1. Explorateur PLUi", demo: true },
  { id: "controle", titre: "2. Contrôle CNIG", demo: true },
  { id: "foncier", titre: "3. Foncier", demo: true },
  { id: "ads", titre: "4. Droit des sols", demo: true },
  { id: "sobriete", titre: "5. Sobriété foncière", demo: true },
];
