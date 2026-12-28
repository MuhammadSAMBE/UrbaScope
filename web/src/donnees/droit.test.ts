import { describe, expect, it } from "vitest";
import { evaluer, type FaitsDroit, type PrescriptionDroit, type ServitudeDroit, type SupAbsente, type ZoneDroit } from "./droit";

const zone = (libelle: string, typezone: string, part: number): ZoneDroit =>
  ({ libelle, libelong: null, typezone, urlfic: `https://exemple/${libelle}.pdf`, surface_m2: Math.round(part * 1000), part });

const psc = (typepsc: string, stypepsc: string, effet: PrescriptionDroit["effet"], part: number | null, geom: "s" | "l" | "p" = "s"): PrescriptionDroit => ({
  geom_type: geom, gid: Math.round(Math.random() * 1e6), libelle: `Prescription ${typepsc}-${stypepsc}`, txt: null, typepsc, stypepsc,
  effet, effet_inconnu: false, resume: "résumé", section: null, libelle_cnig: null, page_cnig: 30, document: "T6_1",
  url: "https://exemple/liste.pdf", page: 7, methode: "identifiant", surface_m2: part != null ? part * 1000 : null, part, longueur_m: null,
});

const faits = (zones: ZoneDroit[], prescriptions: PrescriptionDroit[] = []): FaitsDroit => ({
  parcelle: { idu: "38185000AB0012", insee: "38185", commune: "Grenoble", section: "AB", numero: "12", contenance: 1000, surface_m2: 1000, bbox: [5.7, 45.1, 5.71, 45.11] },
  regles: { zones, prescriptions, document: { idurba: "200040715_PLUI_20260915", datappro: "20260915", nomproc: "MC2" } },
  sources: [], mention: "Document d'information sans valeur juridique.",
});

describe("avis de la fiche parcelle", () => {
  it("zone U sans prescription : favorable", () => {
    expect(evaluer(faits([zone("UC1", "U", 1)]), "maison").niveau).toBe("favorable");
  });

  it("zone N : maison défavorable, extension sous conditions", () => {
    const f = faits([zone("N", "N", 1)]);
    expect(evaluer(f, "maison").niveau).toBe("defavorable");
    expect(evaluer(f, "extension").niveau).toBe("sous_conditions");
  });

  it("secteur strict As : extension défavorable", () => {
    expect(evaluer(faits([zone("As", "A", 1)]), "extension").niveau).toBe("defavorable");
  });

  it("zone A : maison défavorable, avec la réserve du logement agricole", () => {
    const a = evaluer(faits([zone("A", "A", 1)]), "maison");
    expect(a.niveau).toBe("defavorable");
    expect(a.raisons[0].texte).toMatch(/exploitation agricole/);
  });

  it("STECAL : à vérifier", () => {
    expect(evaluer(faits([zone("NLt1", "N", 1)]), "maison").niveau).toBe("a_verifier");
  });

  it("parcelle sur deux zones U et N : sous conditions, implanter en zone U", () => {
    const a = evaluer(faits([zone("UD2", "U", 0.6), zone("N", "N", 0.4)]), "maison");
    expect(a.niveau).toBe("sous_conditions");
    expect(a.raisons.some((r) => /partie en zone UD2/.test(r.texte))).toBe(true);
  });

  it("parcelle sur deux zones A et N : défavorable", () => {
    expect(evaluer(faits([zone("A", "A", 0.5), zone("N", "N", 0.5)]), "maison").niveau).toBe("defavorable");
  });

  it("une zone sous 5 % de la parcelle ne décide pas", () => {
    expect(evaluer(faits([zone("UC1", "U", 0.97), zone("N", "N", 0.03)]), "maison").niveau).toBe("favorable");
  });

  it("emplacement réservé sur toute la parcelle : défavorable", () => {
    expect(evaluer(faits([zone("UC1", "U", 1)], [psc("05", "01", "interdit", 1)]), "maison").niveau).toBe("defavorable");
  });

  it("emplacement réservé sur une partie : sous conditions, hors de l'emprise", () => {
    const a = evaluer(faits([zone("UC1", "U", 1)], [psc("05", "01", "interdit", 0.3)]), "maison");
    expect(a.niveau).toBe("sous_conditions");
    expect(a.raisons[0].texte).toMatch(/hors de son emprise/);
  });

  it("emplacement réservé : la démolition n'est pas bloquée", () => {
    expect(evaluer(faits([zone("UC1", "U", 1)], [psc("05", "01", "interdit", 1)]), "demolition").niveau).toBe("favorable");
  });

  it("patrimoine bâti protégé : démolition sous conditions", () => {
    expect(evaluer(faits([zone("UC1", "U", 1)], [psc("07", "01", "protège", 1)]), "demolition").niveau).toBe("sous_conditions");
  });

  it("périmètre d'attente : maison défavorable, extension sous conditions", () => {
    const f = faits([zone("UC1", "U", 1)], [psc("05", "07", "interdit", 1)]);
    expect(evaluer(f, "maison").niveau).toBe("defavorable");
    expect(evaluer(f, "extension").niveau).toBe("sous_conditions");
  });

  it("donnée absente : aucune zone, à vérifier", () => {
    expect(evaluer(faits([]), "maison").niveau).toBe("a_verifier");
  });

  it("zonage incomplet sur la parcelle : à vérifier", () => {
    expect(evaluer(faits([zone("UC1", "U", 0.8)]), "maison").niveau).toBe("a_verifier");
  });

  it("une prescription qui informe ne change pas l'avis", () => {
    expect(evaluer(faits([zone("UC1", "U", 1)], [psc("47", "03", "informe", 1)]), "maison").niveau).toBe("favorable");
  });
});

describe("article 1.1 des zones urbaines", () => {
  const uv = { ...zone("UV", "U", 1), urlfic: "https://exemple/UV.pdf", logement: "interdit" as const, logement_page: 5, logement_extrait: "Sont interdites : les constructions destinées au logement." };
  it("zone UV : maison défavorable, avec l'extrait du règlement", () => {
    const a = evaluer(faits([uv]), "maison");
    expect(a.niveau).toBe("defavorable");
    expect(a.raisons[0].lien).toBe("https://exemple/UV.pdf#page=5");
  });
  it("zone UE1v, secteur d'exception : favorable", () => {
    const ue = { ...zone("UE1v", "U", 1), urlfic: "https://exemple/UE1.pdf", logement: "interdit" as const, logement_exception: "UE1v", logement_page: 5, logement_extrait: "x" };
    expect(evaluer(faits([ue]), "maison").niveau).toBe("favorable");
  });
  it("zone UE1nv, voisine de l'exception : à vérifier", () => {
    const ue = { ...zone("UE1nv", "U", 1), urlfic: "https://exemple/UE1.pdf", logement: "interdit" as const, logement_exception: "UE1v", logement_page: 5, logement_extrait: "x" };
    expect(evaluer(faits([ue]), "maison").niveau).toBe("a_verifier");
  });
  it("secteur UD3v seulement : UD3 reste favorable", () => {
    const ud = { ...zone("UD3", "U", 1), urlfic: "https://exemple/UD3.pdf", logement: "interdit" as const, logement_secteur: "UD3v", logement_page: 5, logement_extrait: "x" };
    expect(evaluer(faits([ud]), "maison").niveau).toBe("favorable");
    expect(evaluer(faits([{ ...ud, libelle: "UD3v" }]), "maison").niveau).toBe("defavorable");
  });
});

const sup = (categorie: string, part: number, extra: Partial<ServitudeDroit> = {}): ServitudeDroit => ({
  categorie, nom: `Servitude ${categorie}`, typeass: null, typegen: null, geometrie_fictive: false, protection: null,
  gestionnaire: "DDT38", actes: [], surface_m2: part * 1000, part, titre: null, effet: "limite", resume: "résumé",
  document: "1A1", document_page: 10, page_liste: 10, plan: null, ...extra,
});
const avecSup = (f: FaitsDroit, touchees: ServitudeDroit[], absentes: SupAbsente[] = []) =>
  ({ ...f, servitudes: { touchees, absentes, liste_url: "https://exemple/1A1.pdf" } });

describe("servitudes d'utilité publique", () => {
  it("plusieurs servitudes : sous conditions, une raison par servitude", () => {
    const a = evaluer(avecSup(faits([zone("UC1", "U", 1)]), [sup("I4", 0.3), sup("T1", 0.1)]), "maison");
    expect(a.niveau).toBe("sous_conditions");
    expect(a.raisons.filter((r) => r.bloc === "B")).toHaveLength(2);
  });

  it("enveloppe de PPR : à vérifier", () => {
    expect(evaluer(avecSup(faits([zone("UC1", "U", 1)]), [sup("PM1", 1)]), "maison").niveau).toBe("a_verifier");
  });

  it("géométrie fictive : pas de raison", () => {
    const a = evaluer(avecSup(faits([zone("UC1", "U", 1)]), [sup("A4", 1, { geometrie_fictive: true })]), "maison");
    expect(a.niveau).toBe("favorable");
  });

  it("abords AC1 dans le SPR : ne s'appliquent pas, le monument reste", () => {
    const abords = sup("AC1", 1, { typeass: "Périmètre des abords" });
    const monument = sup("AC1", 0.2, { typeass: "Monument historique" });
    const a = evaluer(avecSup(faits([zone("UC1", "U", 1)]), [abords, monument, sup("AC4", 1)]), "maison");
    expect(a.raisons.filter((r) => r.regle === "AC1")).toHaveLength(1);
    expect(a.raisons.filter((r) => r.regle === "AC4")).toHaveLength(1);
  });

  it("site inscrit : avis conforme de l'ABF pour une démolition", () => {
    const a = evaluer(avecSup(faits([zone("UC1", "U", 1)]), [sup("AC2", 1, { protection: "inscrit" })]), "demolition");
    expect(a.raisons.find((r) => r.bloc === "B")?.texte).toMatch(/avis conforme/);
  });

  it("démolition : une ligne électrique ne compte pas", () => {
    expect(evaluer(avecSup(faits([zone("UC1", "U", 1)]), [sup("I4", 1)]), "demolition").niveau).toBe("favorable");
  });

  it("catégorie absente des données : l'avis ne change pas", () => {
    const f = avecSup(faits([zone("UC1", "U", 1)]), [], [{ code: "PT3", titre: "Communications", page: 49, plan: null }]);
    expect(evaluer(f, "maison").niveau).toBe("favorable");
  });
});
