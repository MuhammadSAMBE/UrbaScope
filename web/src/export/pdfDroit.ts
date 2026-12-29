import type { Map as CarteML } from "maplibre-gl";
import {
  LIBELLES_NIVEAU, PROJETS, changementsDeRegle, exempleTaxe, formalite, libelleLisible, lienPage, pointsDecisifs, regrouperPrescriptions,
  regrouperServitudes, resteAVerifier, type Avis, type FaitsDroit, type Projet } from "../donnees/droit";

// Fiche PDF A4 : avis en tête, raisons, règles, sources et dates, mention légale.
export async function exporterDroitPdf(f: FaitsDroit, avis: Avis, projet: Projet, carte: CarteML): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const marge = 15;
  const largeur = 210 - 2 * marge;
  let y = marge;
  const ligne = (texte: string, taille = 10, gras = false) => {
    doc.setFont("helvetica", gras ? "bold" : "normal");
    doc.setFontSize(taille);
    for (const l of doc.splitTextToSize(texte, largeur) as string[]) {
      if (y > 280) { doc.addPage(); y = marge; }
      doc.text(l, marge, y);
      y += taille * 0.45;
    }
    y += 1.5;
  };
  const p = f.parcelle;
  ligne(`Fiche parcelle : ${p.section} ${p.numero}, ${p.commune}`, 15, true);
  ligne(`Référence cadastrale ${p.idu}. Édition du ${new Date().toLocaleDateString("fr-FR")}.`, 9);
  ligne("Document d'information sans valeur juridique.", 10, true);
  ligne(f.mention, 8);
  ligne(`Avis : ${LIBELLES_NIVEAU[avis.niveau]}. Projet : ${PROJETS.find((x) => x.id === projet)?.libelle}. Au vu des données publiées.`, 13, true);

  carte.fitBounds(p.bbox, { padding: 60, maxZoom: 18, duration: 0 });
  await new Promise<void>((ok) => carte.once("idle", () => ok()));
  const canvas = carte.getCanvas();
  const h = Math.min(90, (largeur * canvas.height) / canvas.width);
  doc.addImage(canvas.toDataURL("image/jpeg", 0.85), "JPEG", marge, y, largeur, h);
  y += h + 4;

  ligne("Points décisifs", 12, true);
  for (const r of pointsDecisifs(avis)) ligne(`[${LIBELLES_NIVEAU[r.niveau]}] ${r.texte}${r.lien ? ` (${r.lien})` : ""}`, 9);
  const reste = resteAVerifier(f, avis);
  if (reste.length) {
    ligne("Ce qu'il reste à vérifier", 12, true);
    for (const t of reste) ligne(`- ${t}`, 9);
  }
  if (avis.raisons.length > 3) {
    ligne("Autres raisons", 12, true);
    for (const r of avis.raisons.slice(3)) ligne(`[${LIBELLES_NIVEAU[r.niveau]}] ${r.texte}${r.lien ? ` (${r.lien})` : ""}`, 9);
  }
  ligne("A. Règles du PLUi", 12, true);
  for (const z of f.regles.zones) ligne(`Zone ${z.libelle} (${z.typezone}) : ${(z.part * 100).toFixed(1)} % de la parcelle. ${z.urlfic ?? ""}`, 9);
  for (const { objet: x, nombre } of regrouperPrescriptions(f.regles.prescriptions))
    ligne(`${x.effet} : ${x.typepsc}-${x.stypepsc} ${libelleLisible(x)}${nombre > 1 ? ` (${nombre} objets)` : ""}. ${lienPage(x.url, x.page) ?? "page non trouvée"}`, 8);
  if (f.servitudes) {
    ligne("B. Servitudes d'utilité publique", 12, true);
    const reelles = f.servitudes.touchees.filter((s) => !s.geometrie_fictive);
    if (!reelles.length) ligne("Aucune servitude trouvée dans les données publiées.", 9);
    for (const { objet: s, nombre } of regrouperServitudes(reelles)) {
      const a = s.actes[0];
      ligne(`${s.categorie} ${nombre > 1 ? `${s.typeass ?? ""}, ${nombre} périmètres : jusqu'à` : `${s.nom ?? ""} :`} ${(s.part * 100).toFixed(1)} % de la parcelle. Gestionnaire : ${s.gestionnaire ?? "non publié"}.`
        + (a ? ` ${a.type ?? "Acte"} du ${a.date ? new Date(a.date).toLocaleDateString("fr-FR") : "?"}. ${a.url ?? ""}` : " Acte non publié."), 8);
    }
    if (f.servitudes.absentes.length)
      ligne(`Catégories citées pour la commune sans périmètre publié (annexe 1A1, plans 1B) : ${f.servitudes.absentes.map((a) => a.code).join(", ")}.`, 8);
  }
  if (f.preemption) {
    ligne("C. Droit de préemption", 12, true);
    const noms = { dpu: "DPU simple", dpur: "DPU renforcé", zad: "ZAD" };
    for (const s of f.preemption.statuts)
      ligne(`${noms[s.type]} : ${s.statut} (${s.methode === "zonage" ? "zones U et AU, notice 5A page 3" : "atlas 5B numérisé"}).`, 9);
    for (const d of f.preemption.deliberations)
      ligne(`${d.type} ${d.secteur || "commune"} : délibération du ${d.dates}. Notice 5A, page ${d.page}.`, 8);
    for (const k of f.preemption.planches)
      ligne(`Atlas 5B, planche ${k.planche} (page ${k.page}) : ${k.statut}${k.erreur_mediane_m != null ? `, écart médian ${k.erreur_mediane_m} m, 90 % sous ${k.erreur_p90_m} m` : ""}.`, 8);
  }
  if (f.risques) {
    const r = f.risques;
    ligne("D. Risques et taxe d'aménagement", 12, true);
    for (const p of r.ppr) ligne(`${p.famille} : ${p.libelle ?? p.id_gaspar}${p.date_modification ? `, mis à jour le ${new Date(p.date_modification).toLocaleDateString("fr-FR")}` : ""}.`, 8);
    for (const z of r.pprt) ligne(`Zone de PPRT ${z.nom ?? z.codezone} : ${(z.part * 100).toFixed(1)} % de la parcelle. ${z.urlfic ?? ""}`, 8);
    ligne(`Argiles : ${r.argile.length ? r.argile.map((a) => `classe ${a.classe} sur ${(a.part * 100).toFixed(0)} %`).join(", ") : "hors zones exposées cartographiées"}. `
      + `SIS : ${r.sis.length ? r.sis.map((s) => s.nom ?? s.id_inventaire).join(", ") : "aucun trouvé dans les données publiées"}. `
      + `Sismicité : ${r.commune?.sismicite ?? "?"}. Radon : catégorie ${r.commune?.radon_classe ?? "?"}.`, 8);
    const ex = exempleTaxe(r);
    if (r.taxe) ligne(`Taxe d'aménagement : part intercommunale ${r.taxe.taux_communal} %, part départementale ${r.taxe.taux_departemental} %.`
      + (ex ? ` Exemple, maison de 120 m² en résidence principale : ${ex.communal} € + ${ex.departemental} € = ${ex.communal + ex.departemental} €.` : ""), 8);
  }
  const fo = formalite(f, projet);
  ligne("E. Autorisation à prévoir", 12, true);
  ligne(`${fo.titre}. ${fo.regles.join(" ")}`, 9);
  if (fo.abf) ligne(`ABF : ${fo.abf}`, 8);
  ligne(`Sources : ${fo.sources.map((x) => `${x.libelle} ${x.url}`).join(", ")}.${fo.articles.length ? ` Articles cités par ces pages, non relus sur Légifrance : ${fo.articles.join(", ")}.` : ""}`, 8);
  const sit = f.autorisations?.sitadel ?? [];
  if (sit.length) ligne(`Sitadel autour de la parcelle : ${["PC", "DP", "PA", "PD"].map((t) => `${t} ${sit.filter((x) => x.type_dau === t).reduce((a, x) => a + x.nb, 0)}`).join(", ")}, depuis ${Math.min(...sit.map((x) => x.annee))}.`, 8);
  if (f.evolution) {
    const e = f.evolution, d = (v: string) => `${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}`;
    const ch = changementsDeRegle(e);
    ligne("F. Ce qui a changé", 12, true);
    ligne(`PLUi du ${d(e.versions.avant)} comparé à celui du ${d(e.versions.apres)}.`, 8);
    if (!ch.length) ligne("Aucune règle du PLUi changée sur la parcelle entre ces deux versions.", 9);
    for (const c of ch) ligne(`${c.typepsc ? `${c.typepsc}-${c.stypepsc} ` : ""}${c.objet} : avant ${c.avant}, après ${c.apres}. ${c.consequence}${c.en_limite ? " En limite de parcelle, à vérifier." : ""}`, 8);
  }
  ligne("Sources et dates", 12, true);
  for (const s of f.sources) ligne(`${s.nom}, ${s.producteur}, ${s.licence}${s.version ? `, ${s.version}` : ""}. Téléchargé le ${s.date_telechargement ? new Date(s.date_telechargement).toLocaleDateString("fr-FR") : "?"}.`, 8);
  doc.save(`fiche_droit_${p.idu}.pdf`);
}
