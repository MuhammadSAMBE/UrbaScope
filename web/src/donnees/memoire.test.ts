import { describe, expect, it } from "vitest";
import { comparer, deplier, lienNotice, pour100, type RegleZone } from "./memoire";

const toutes = ["20200528", "20210702", "20221216", "20230310"];

describe("histoire compacte de la démo", () => {
  it("recopie la zone sur chaque version jusqu'au changement suivant", () => {
    const h = deplier("38421000AN0753", { v: [["20200528", "UD1 100 %", "U"], ["20221216", "UD2 100 %", "U"]], c: [["20220422", "20221216", 1, "baisse"]] }, toutes);
    expect(h.versions.map((v) => v.zones)).toEqual(["UD1 100 %", "UD1 100 %", "UD2 100 %", "UD2 100 %"]);
    expect(h.changements).toEqual([{ avant: "20220422", apres: "20221216", part: 1, classe: "baisse" }]);
  });
  it("ne crée rien avant la première version connue de la parcelle", () => {
    expect(deplier("x", { v: [["20221216", "UD2 100 %", "U"]], c: [] }, toutes).versions.map((v) => v.version)).toEqual(["20221216", "20230310"]);
  });
  it("rend une histoire vide pour une parcelle absente", () => {
    expect(deplier("x", undefined, toutes)).toEqual({ idu: "x", versions: [], changements: [] });
  });
});

describe("règle avant et après", () => {
  const regle = (r: Partial<RegleZone>): RegleZone => ({
    libelle: "UD1", ligne: "UD1", reglement: "UD1", hauteur_m: null, hauteur_libre: false, page_hauteur: null,
    emprise_pct: null, emprise_libre: false, page_emprise: null, note: null, ...r,
  });
  it("distingue non réglementée et non lisible, et cite la page", () => {
    const c = comparer(regle({ hauteur_m: 13, page_hauteur: 13, emprise_libre: true, page_emprise: 12 }),
      regle({ reglement: "UD2", hauteur_m: 10, page_hauteur: 13 }))!;
    expect(c.map((x) => [x.avant, x.apres])).toEqual([["13 m", "10 m"], ["non réglementée", "non lisible"]]);
    expect(c[0].lienAvant).toMatch(/UD1\.pdf#page=13$/);
    expect(c[1].lienApres).toBeNull();
  });
  it("ne compare pas une zone absente du règlement", () => {
    expect(comparer(regle({ reglement: null }), regle({}))).toBeNull();
  });
});

describe("pour100 et lienNotice", () => {
  it("rapporte à 100 parcelles, au dixième sous 10, et refuse une mesure absente", () => {
    expect(pour100(13, 2757)).toBe(0.5);
    expect(pour100(88, 500)).toBe(18);
    expect(pour100(null, 100)).toBeNull();
    expect(pour100(3, 0)).toBeNull();
  });
  it("pointe la page du bon volume de la notice", () => {
    const base = "https://exemple.invalid/";
    expect(lienNotice(base, "3_1", 184)).toBe(`${base}Notice_Vol_3_1_modifs_portee_communale.pdf#page=184`);
    expect(lienNotice(base, null, null)).toBeNull();
  });
});
