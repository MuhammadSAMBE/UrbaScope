import { describe, expect, it } from "vitest";
import { quartiles } from "../espaces/Sobriete";
import { sommer, trajectoire, type Flux } from "./sobriete";

const flux = (annee: number, surface_ha: number, usage: Flux["usage"] = "habitat"): Flux => ({ annee, usage, surface_ha });

describe("trajectoire indicative", () => {
  it("cumule au 1er janvier les flux des années précédentes", () => {
    const t = trajectoire([flux(2019, 5), flux(2021, 1), flux(2022, 2), flux(2022, 0.5, "route"), flux(2023, 1), flux(2024, 1)], 10);
    expect(t[0]).toEqual({ annee: 2021, cumul: 0, reguliere: 0 });
    expect(t.find((p) => p.annee === 2023)?.cumul).toBe(3.5);
    expect(t.find((p) => p.annee === 2025)?.cumul).toBe(5.5);
    // Années sans flux connu : pas de point, pour ne pas prolonger la courbe.
    expect(t.find((p) => p.annee === 2026)?.cumul).toBeNull();
    expect(t[t.length - 1]).toMatchObject({ annee: 2031, reguliere: 10 });
  });
});

describe("somme des flux", () => {
  it("regroupe par année et destination", () => {
    expect(sommer([flux(2020, 1.2), flux(2020, 0.3), flux(2021, 1, "fer")])).toEqual([flux(2020, 1.5), flux(2021, 1, "fer")]);
  });
});

describe("quartiles de la légende", () => {
  it("arrondit à deux chiffres significatifs et retire les doublons", () => {
    expect(quartiles([1, 2, 3, 4, 5, 6, 7, 8])).toEqual([3, 5, 7]);
    expect(quartiles([0, 0, 0, 0, 1234])).toEqual([0]);
    expect(quartiles([1, 2])).toEqual([]);
  });
});
