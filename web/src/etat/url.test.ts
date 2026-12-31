import { describe, expect, it } from "vitest";
import { ETAT_DEFAUT, ecrireEtat, lireEtat } from "./url";

describe("état dans l'URL", () => {
  it("relit ce qu'il écrit", () => {
    const e = { ...ETAT_DEFAUT, espace: "explorateur", zoom: 16.5, idu: "38185000AB0012", couches: ["zonage", "psc"], typezones: ["U"], commune: "38185" };
    expect(lireEtat(ecrireEtat(e))).toEqual({ ...e, lon: Number(e.lon.toFixed(5)), lat: Number(e.lat.toFixed(5)) });
  });
  it("rejette un identifiant de parcelle mal formé", () => {
    expect(lireEtat("#idu=<script>").idu).toBeNull();
    expect(lireEtat("#commune=abc").commune).toBeNull();
  });
  it("borne les valeurs numériques", () => {
    const e = lireEtat("#z=99&op=250&lat=200");
    expect(e.zoom).toBe(20);
    expect(e.opacite).toBe(100);
    expect(e.lat).toBe(85);
  });
  it("relit les filtres du contrôle", () => {
    const e = { ...ETAT_DEFAUT, espace: "controle", jeu: "migration" as const, regle: "Z05", gravite: "majeur", onglet: "migration" };
    expect(lireEtat(ecrireEtat(e))).toEqual({ ...e, lon: Number(e.lon.toFixed(5)), lat: Number(e.lat.toFixed(5)) });
    expect(lireEtat("#jeu=autre&regle=DROP&grav=grave").jeu).toBe("plui");
    expect(lireEtat("#regle=DROP&grav=grave").regle).toBeNull();
  });
  it("relit les deux dates de la mémoire, seulement dans son espace", () => {
    const e = { ...ETAT_DEFAUT, espace: "memoire", avant: "20220422", apres: "20221216" };
    expect(lireEtat(ecrireEtat(e))).toMatchObject({ avant: "20220422", apres: "20221216" });
    expect(ecrireEtat({ ...e, espace: "droit" })).not.toContain("avant=");
    expect(lireEtat("#avant=2022&apres=<b>")).toMatchObject({ avant: null, apres: null });
  });
  it("garde les valeurs par défaut pour un fragment vide", () => {
    expect(lireEtat("")).toEqual(ETAT_DEFAUT);
  });
});
