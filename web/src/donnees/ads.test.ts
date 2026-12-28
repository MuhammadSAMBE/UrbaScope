import { describe, expect, it } from "vitest";
import cas from "../../../tests/jeux/alertes_cas.json";
import { alertes, majoration, type Regles } from "./ads";
import type { Fiche } from "./acces";

// Même jeu que tests/python/test_ads.py : la fiche de la carte et l'API produisent les mêmes alertes.
const regles = cas.regles as unknown as Regles;

describe("alertes d'instruction", () => {
  for (const c of cas.fiches) {
    it(c.nom, () => {
      const fiche = c as unknown as Pick<Fiche, "servitudes" | "prescriptions">;
      expect(alertes(fiche, regles).map((a) => a.code)).toEqual(c.codes);
      expect(majoration(fiche, regles)).toBe(c.majoration);
    });
  }
});
