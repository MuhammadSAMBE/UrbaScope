import { describe, expect, it } from "vitest";
import { quintiles } from "../espaces/Foncier";
import { PARAMETRES_DEFAUT, aire, dansPolygone, decoderParametres, encoderParametres, retenue, type Candidat, type Parametres } from "./foncier";
import cas from "../../../tests/jeux/potentiel_cas.json";

// Mêmes cas que tests/python/test_foncier.py : la carte et l'API doivent retenir les mêmes parcelles.
const CAS = cas as unknown as {
  candidats: (Candidat & { nom: string })[];
  scenarios: { nom: string; parametres: Parametres; retenus: string[] }[];
};

describe("filtre du potentiel", () => {
  for (const s of CAS.scenarios) {
    it(`scénario ${s.nom}`, () => {
      const retenus = CAS.candidats.filter((c) => retenue(c, s.parametres)).map((c) => c.nom).sort();
      expect(retenus).toEqual([...s.retenus].sort());
    });
  }
});

describe("paramètres dans l'URL", () => {
  it("aller-retour", () => {
    const p: Parametres = { surface_min: 800, bati_max: 2, pente_max: 15, largeur_min: 12, zones: ["U", "AUs"], exclure: ["parc", "oap"] };
    expect(decoderParametres(encoderParametres(p))).toEqual(p);
  });
  it("valeurs hors bornes ou inconnues", () => {
    const p = decoderParametres("10,99,500,80,A.N.U,parc.inconnu");
    expect(p).toEqual({ surface_min: 150, bati_max: 29, pente_max: 100, largeur_min: 50, zones: ["U"], exclure: ["parc"] });
    expect(decoderParametres(null)).toEqual(PARAMETRES_DEFAUT);
  });
});

describe("géométrie des secteurs", () => {
  const carre = { type: "Polygon" as const, coordinates: [[[5.72, 45.186], [5.728, 45.186], [5.728, 45.191], [5.72, 45.191], [5.72, 45.186]]] };
  it("aire proche de la valeur Lambert 93", () => {
    // 0,008° × 0,005° à 45,19° N : environ 629 m × 556 m.
    expect(aire(carre) / 1e4).toBeGreaterThan(34);
    expect(aire(carre) / 1e4).toBeLessThan(36);
  });
  it("point dans le polygone", () => {
    expect(dansPolygone(5.724, 45.188, carre)).toBe(true);
    expect(dansPolygone(5.73, 45.188, carre)).toBe(false);
  });
});

describe("classes de prix", () => {
  it("quintiles arrondis à 10 €", () => {
    expect(quintiles([1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500])).toEqual([2000, 3000, 4000, 5000]);
  });
  it("moins de 5 communes : pas de classes", () => {
    expect(quintiles([1000, 2000])).toEqual([]);
  });
});
