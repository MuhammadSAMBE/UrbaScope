import { describe, expect, it } from "vitest";
import { changementsDeRegle, evaluer, refaireFiche, exempleTaxe, formalite, libelleLisible, pointsDecisifs, resteAVerifier, type Changement, type FaitsDroit, type PrescriptionDroit, type Risques, type ServitudeDroit, type SupAbsente, type ZoneDroit, type ZonePprn } from "./droit";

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

const risques = (extra: Partial<Risques> = {}): Risques => ({
  commune: { sismicite_code: "4", sismicite: "4 - MOYENNE", radon_classe: "1" },
  ppr: [{ id_gaspar: "X", famille: "PPRT", libelle: "PPRT", modele: "PPRT", date_modification: null, zonage_existe: true,
    types: [{ code: "02", libelle: "Prescriptions" }, { code: "04", libelle: "Interdiction stricte" }] }],
  pprt: [], argile: [{ classe: 2, part: 1 }], sis: [],
  taxe: { taux_communal: 5, origine: "commune", date_effet: "2026-01-01", taux_departemental: 2.5, date_effet_departement: "2022-01-01" },
  valeur_forfaitaire: { annee: 2026, euros_m2: 892, source: "https://exemple", verifie: "" }, annexes_url: "https://exemple/", ...extra,
});
const zonePprt = (typereg: string, part: number) => ({ id_gaspar: "X", nom: "Zone", codezone: "R", typereg, urlfic: null, part });

describe("risques et taxe", () => {
  it("zone d'interdiction stricte d'un PPRT sur toute la parcelle : maison défavorable", () => {
    const f = { ...faits([zone("UC1", "U", 1)]), risques: risques({ pprt: [zonePprt("04", 1)] }) };
    const a = evaluer(f, "maison");
    expect(a.niveau).toBe("defavorable");
    expect(a.raisons[0].texte).toMatch(/Interdiction stricte/);
  });

  it("zone de prescriptions d'un PPRT : sous conditions", () => {
    expect(evaluer({ ...faits([zone("UC1", "U", 1)]), risques: risques({ pprt: [zonePprt("02", 1)] }) }, "maison").niveau).toBe("sous_conditions");
  });

  it("secteur d'information sur les sols : à vérifier", () => {
    const f = { ...faits([zone("UC1", "U", 1)]), risques: risques({ sis: [{ id_inventaire: "38SIS1", nom: "Site", part: 0.5 }] }) };
    expect(evaluer(f, "maison").niveau).toBe("a_verifier");
  });

  it("argiles, séisme et radon ne changent pas l'avis", () => {
    expect(evaluer({ ...faits([zone("UC1", "U", 1)]), risques: risques() }, "maison").niveau).toBe("favorable");
  });

  it("taxe : maison de 120 m², abattement sur 100 m², taux 5 % et 2,5 %", () => {
    // 100 × 892 × 0,5 + 20 × 892 = 62 440 € ; 5 % = 3 122 € ; 2,5 % = 1 561 €.
    expect(exempleTaxe(risques())).toEqual({ base: 62440, communal: 3122, departemental: 1561 });
  });
});

describe("autorisation à prévoir", () => {
  const avecSup = (z: ZoneDroit[], s: ServitudeDroit[], p: PrescriptionDroit[] = []): FaitsDroit => ({ ...faits(z, p), servitudes: { touchees: s, absentes: [], liste_url: "x" } });

  it("extension en zone U : seuils de 20 et 40 m²", () => {
    const f = formalite(faits([zone("UC1", "U", 1)]), "extension");
    expect(f.regles.join(" ")).toMatch(/De 20 à 40 m²/);
    expect(f.abf).toBeNull();
  });
  it("extension en zone N : permis au-delà de 20 m²", () => {
    expect(formalite(faits([zone("N", "N", 1)]), "extension").regles.join(" ")).toMatch(/Plus de 20 m² : permis/);
  });
  it("démolition d'un élément de patrimoine protégé par le PLUi : permis de démolir", () => {
    const f = formalite(faits([zone("UC1", "U", 1)], [psc("07", "01", "protège", 1)]), "demolition");
    expect(f.titre).toBe("Permis de démolir");
    expect(f.sources[0].url).toMatch(/T1_3_REGLEMENT_PATRIMOINE\.pdf#page=12$/);
  });
  it("démolition sans protection : à vérifier en mairie", () => {
    expect(formalite(faits([zone("UC1", "U", 1)]), "demolition").titre).toBe("À vérifier en mairie");
  });
  it("clôture aux abords d'un monument : déclaration préalable et ABF signalé", () => {
    const f = formalite(avecSup([zone("UC1", "U", 1)], [sup("AC1", 1)]), "cloture");
    expect(f.titre).toBe("Déclaration préalable");
    expect(f.abf).toMatch(/ABF/);
  });
  it("division en secteur protégé : à vérifier", () => {
    expect(formalite(avecSup([zone("UC1", "U", 1)], [sup("AC4", 1)]), "division").regles.join(" ")).toMatch(/À vérifier/);
  });
  it("une servitude à géométrie fictive ne déclenche pas l'ABF", () => {
    expect(formalite(avecSup([zone("UC1", "U", 1)], [sup("AC1", 1, { geometrie_fictive: true })]), "maison").abf).toBeNull();
  });
});

it("site inscrit dans un SPR : les deux mentions ABF", () => {
  const f = formalite({ ...faits([zone("UA1", "U", 1)]), servitudes: { touchees: [sup("AC2", 1, { protection: "inscrit" }), sup("AC4", 1)], absentes: [], liste_url: "x" } }, "cloture");
  expect(f.abf).toMatch(/avis simple/);
  expect(f.abf).toMatch(/Secteur protégé/);
});

describe("ce qui a changé", () => {
  const ch = (nature: Changement["nature"]): Changement => ({ nature, typepsc: "07", stypepsc: "04", objet: "Zone humide", avant: "0 %", apres: "100 %",
    part_ecart: 1, en_limite: false, consequence: "Nouvelle prescription.", effet: "protège", libelle_cnig: null });
  it("les corrections d'écriture et les liens ne comptent pas comme règle changée", () => {
    const e = { versions: { avant: "20260305", apres: "20260915" }, changements: [ch("ajout"), ch("correction"), ch("pièce")] };
    expect(changementsDeRegle(e).map((c) => c.nature)).toEqual(["ajout"]);
  });
  it("l'avis ne dépend pas des changements", () => {
    const f = faits([zone("UC1", "U", 1)]);
    const e = { versions: { avant: "20260305", apres: "20260915" }, changements: [ch("ajout")] };
    expect(evaluer({ ...f, evolution: e }, "maison")).toEqual(evaluer(f, "maison"));
  });
});

describe("fiches de la démo", () => {
  it("refait la fiche : parties de la commune et objets partagés", () => {
    const commune = { mention: "Document d'information sans valeur juridique.", "servitudes/absentes": [{ categorie: "T5" }], "risques/ppr": [] };
    const objets = [{ libelle: "UC1", typezone: "U" }];
    const p = { parcelle: { idu: "38185000AB0012" }, regles: { zones: [{ $: 0, part: 0.4, surface_m2: 400 }], prescriptions: [] },
      servitudes: { touchees: [], liste_url: "x" }, risques: { ppr: [{ famille: "PPRN" }] }, sources: [] };
    const f = refaireFiche(commune, objets, p) as unknown as Record<string, Record<string, unknown>>;
    expect(f.regles.zones).toEqual([{ libelle: "UC1", typezone: "U", part: 0.4, surface_m2: 400 }]);
    expect(f.servitudes.absentes).toEqual([{ categorie: "T5" }]);
    expect(f.mention).toMatch(/sans valeur juridique/);
    // Une valeur propre à la parcelle l'emporte sur celle de la commune.
    expect(f.risques.ppr).toEqual([{ famille: "PPRN" }]);
  });

  it("refait les zones PPRN : objet partagé, part et présence propres à la parcelle", () => {
    const objets = [{ id_gaspar: "38DDT20190003", codes: "RC5" }];
    const p = { parcelle: {}, regles: { zones: [], prescriptions: [] }, risques: { pprn: [{ $: 0, part: 0.3, present: false }] } };
    const f = refaireFiche({}, objets, p) as unknown as Record<string, Record<string, unknown>>;
    expect(f.risques.pprn).toEqual([{ id_gaspar: "38DDT20190003", codes: "RC5", part: 0.3, present: false }]);
  });
});

describe("règles générales et zones AUc", () => {
  const oap = (libelle: string) => ({ ...psc("18", "05", "oblige", 1), libelle });
  it("OAP paysage et stationnement couvrent tout le territoire : l'avis reste favorable", () => {
    const f = faits([zone("UD3d", "U", 1)], [oap("Les vallons d'altitude"), { ...psc("44", "00", "oblige", 1), libelle: "Zonage stationnement" }]);
    expect(evaluer(f, "maison").niveau).toBe("favorable");
  });
  it("l'OAP qualité de l'air, même code, abaisse l'avis", () => {
    const f = faits([zone("UC1", "U", 1)], [oap("Orientation d'Aménagement et de Programmation : Qualité de l'air")]);
    expect(evaluer(f, "maison").niveau).toBe("sous_conditions");
  });
  it("zone AUc : maison dans une opération d'ensemble, extension à vérifier", () => {
    const f = faits([zone("AUCRU10", "AUc", 1)]);
    expect(evaluer(f, "maison").niveau).toBe("sous_conditions");
    expect(evaluer(f, "maison").raisons[0].texte).toMatch(/opération d'aménagement d'ensemble/);
    expect(evaluer(f, "extension").niveau).toBe("a_verifier");
  });
});

describe("lecture de la fiche", () => {
  it("valeurs nues : nom de la règle ajouté", () => {
    const x = (t: string, s: string, libelle: string) => ({ typepsc: t, stypepsc: s, libelle, libelle_cnig: null });
    expect(libelleLisible(x("39", "02", "17m"))).toBe("Hauteur maximale : 17 m");
    expect(libelleLisible(x("15", "01", "1,5m"))).toBe("Implantation par rapport aux voies : 1,5 m");
    expect(libelleLisible(x("15", "03", "10m"))).toBe("Implantation par rapport aux fonds de parcelle : 10 m");
    expect(libelleLisible(x("25", "00", "le drac"))).toBe("Le drac");
    expect(libelleLisible(x("07", "04", "Zone humide"))).toBe("Zone humide");
  });

  it("doublons regroupés : une raison, l'emprise la plus grande", () => {
    const a = { ...psc("05", "01", "interdit", 0.3), libelle: "ER 1" };
    const b = { ...psc("05", "01", "interdit", 1), libelle: "ER 1" };
    const r = evaluer(faits([zone("UC1", "U", 1)], [a, b]), "maison");
    expect(r.niveau).toBe("defavorable");
    expect(r.raisons.filter((x) => x.regle === "05-01")).toHaveLength(1);
    expect(r.raisons[0].texte).toMatch(/2 objets, jusqu'à 100 %/);
  });

  it("servitudes d'une catégorie regroupées, PPR distincts gardés", () => {
    const i4 = (part: number) => sup("I4", part, { typeass: "Zone de protection", nom: `ligne ${part}` });
    const ppr = (nom: string) => sup("PM1", 1, { nom, typeass: "Enveloppe" });
    const r = evaluer(avecSup(faits([zone("UC1", "U", 1)]), [i4(0.96), i4(0.46), ppr("PPRI Isère"), ppr("PPRI Drac")]), "maison");
    expect(r.raisons.filter((x) => x.regle === "I4")).toHaveLength(1);
    expect(r.raisons.filter((x) => x.regle === "PM1")).toHaveLength(2);
  });

  it("en tête : trois points décisifs, le reste à vérifier sans doublon", () => {
    const f = avecSup(faits([zone("UC1", "U", 1)], [psc("05", "01", "interdit", 1)]),
      [sup("PM1", 1, { nom: "PPRI A" }), sup("PM1", 1, { nom: "PPRI B" }), sup("PM1", 1, { nom: "PPRI C" })],
      [{ code: "T7", titre: "Relations aériennes", page: 12, plan: null }]);
    const a = evaluer(f, "maison");
    expect(pointsDecisifs(a)).toHaveLength(3);
    expect(pointsDecisifs(a)[0].niveau).toBe("defavorable");
    const reste = resteAVerifier(f, a);
    expect(reste.filter((t) => /PPRI/.test(t))).toHaveLength(1);
    expect(reste.some((t) => /T7/.test(t))).toBe(true);
  });
});

describe("zonage réglementaire des PPRN", () => {
  const DRAC = "38DDT20190003";
  const ISERE = "38DDT20040028";
  const zp = (id_gaspar: string, typereg: ZonePprn["typereg"], codes: string | null, part: number, present = true): ZonePprn => ({
    id_gaspar, idsup: `PM1-${id_gaspar}`, libelle: `PPRI ${id_gaspar}`, zonage: "Zonage approuvé", reglement: "https://exemple/reglement.pdf",
    typereg, codes, part, present, tolerance_m: 2.5,
  });
  const avec = (pprn: ZonePprn[], touchees: ServitudeDroit[] = []): FaitsDroit =>
    ({ ...avecSup(faits([zone("UC1", "U", 1)]), touchees), risques: risques({ pprn }) });

  it("zone RC5 du Drac aval sur toute la parcelle : maison défavorable, lien vers la page du règlement", () => {
    const a = evaluer(avec([zp(DRAC, "03", "RC5", 1)]), "maison");
    expect(a.niveau).toBe("defavorable");
    const r = a.raisons.find((x) => x.regle === "PPRN RC5");
    expect(r?.lien).toMatch(/#page=28$/);
    expect(r?.texte).toMatch(/seul le plan approuvé fait foi/);
  });

  it("zone Bi3 de l'Isère amont : sous conditions", () => {
    expect(evaluer(avec([zp(ISERE, "02", "Bi3", 1)]), "maison").niveau).toBe("sous_conditions");
  });

  it("parcelle en limite de deux régimes : à vérifier, avec la tolérance", () => {
    const a = evaluer(avec([zp(DRAC, "03", "RC5", 0.32), zp(DRAC, "00", null, 0.68)]), "maison");
    expect(a.niveau).toBe("a_verifier");
    expect(a.raisons.some((x) => /en limite de zone.*2,5 m près/.test(x.texte))).toBe(true);
  });

  it("zone tracée à moins de la tolérance, hors de la parcelle : à vérifier", () => {
    const a = evaluer(avec([zp(DRAC, "02", "Bc1", 1), zp(DRAC, "03", "RC5", 0)]), "maison");
    expect(a.niveau).toBe("a_verifier");
    expect(a.raisons.some((x) => /zone RC5 à moins de 2,5 m/.test(x.texte))).toBe(true);
  });

  it("un régime absent du voisinage ne compte pas", () => {
    expect(evaluer(avec([zp(DRAC, "02", "Bc1", 1), zp(DRAC, "03", "RC5", 0, false)]), "maison").niveau).toBe("sous_conditions");
  });

  it("parcelle hors de toute zone du plan : pas de raison du plan", () => {
    const a = evaluer(avec([zp(DRAC, "00", null, 1)]), "maison");
    expect(a.niveau).toBe("favorable");
    expect(a.raisons.some((x) => x.bloc === "D" && /PPRN/.test(x.regle ?? ""))).toBe(false);
  });

  it("le zonage remplace l'enveloppe PM1 du même plan, pas celle d'un autre plan", () => {
    const meme = sup("PM1", 1, { nom: "PPRI Drac", idsup: `PM1-${DRAC}` });
    const autre = sup("PM1", 1, { nom: "PPRN autre", idsup: "PM1-autre" });
    expect(evaluer(avec([zp(DRAC, "00", null, 1)], [meme]), "maison").niveau).toBe("favorable");
    expect(evaluer(avec([zp(DRAC, "00", null, 1)], [meme, autre]), "maison").niveau).toBe("a_verifier");
  });

  it("démolition : le zonage ne donne pas de règle", () => {
    expect(evaluer(avec([zp(DRAC, "03", "RC5", 1)]), "demolition").raisons.some((x) => /PPRN/.test(x.regle ?? ""))).toBe(false);
  });
});
