// Liste des espaces. « pret » passe à true quand l'espace est terminé et testé.
// « demo » indique si l'espace marche dans la démo statique, sans API.
export interface Espace { id: string; titre: string; etape: string; pret: boolean; demo: boolean; absentDemo?: string }

export const ESPACES: Espace[] = [
  { id: "accueil", titre: "Accueil", etape: "", pret: false, demo: true },
  { id: "explorateur", titre: "1. Explorateur PLUi", etape: "Noyau", pret: true, demo: true },
  { id: "controle", titre: "2. Contrôle CNIG", etape: "Noyau", pret: true, demo: true },
  { id: "foncier", titre: "3. Foncier", etape: "Métier", pret: true, demo: true },
  { id: "ads", titre: "4. Droit des sols", etape: "Métier", pret: true, demo: true },
  { id: "sobriete", titre: "5. Sobriété foncière", etape: "Métier", pret: true, demo: true },
  { id: "droit", titre: "Fiche parcelle, droit de l'urbanisme", etape: "Métier", pret: false, demo: true },
  { id: "edition", titre: "6. Édition en ligne", etape: "Métier", pret: false, demo: false, absentDemo: "L'édition demande l'API et des comptes. Elle n'existe qu'en mode complet." },
  { id: "habitat", titre: "7. Habitat et population", etape: "Observatoire", pret: false, demo: true },
  { id: "risques", titre: "8. Risques et environnement", etape: "Observatoire", pret: false, demo: true },
  { id: "mobilite", titre: "9. Mobilité et équipements", etape: "Observatoire", pret: false, demo: true },
  { id: "ville3d", titre: "10. Ville en 3D", etape: "Observatoire", pret: false, demo: true },
  { id: "catalogue", titre: "11. Catalogue et open data", etape: "Ouverture", pret: false, demo: true },
  { id: "multicritere", titre: "Analyse multicritère", etape: "Ouverture", pret: false, demo: true },
];
