import type { Map as CarteML } from "maplibre-gl";
import type { Fiche } from "../donnees/acces";

// Fiche PDF A4 : carte de situation, zonage, prescriptions, servitudes, mention légale et sources.
export async function exporterFichePdf(f: Fiche, carte: CarteML): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const marge = 15;
  const largeur = 210 - 2 * marge;
  let y = marge;

  const ligne = (texte: string, taille = 10, gras = false) => {
    doc.setFont("helvetica", gras ? "bold" : "normal");
    doc.setFontSize(taille);
    for (const l of doc.splitTextToSize(texte, largeur) as string[]) {
      if (y > 280) {
        doc.addPage();
        y = marge;
      }
      doc.text(l, marge, y);
      y += taille * 0.45;
    }
    y += 1.5;
  };

  const p = f.parcelle;
  ligne(`Fiche PLUi : parcelle ${p.section} ${p.numero}, ${p.commune}`, 15, true);
  ligne(`Référence cadastrale ${p.idu}. Édition du ${new Date().toLocaleDateString("fr-FR")}.`, 9);
  ligne(f.mention, 9, true);

  // Copie de la carte telle qu'elle est affichée, centrée sur la parcelle.
  carte.fitBounds(p.bbox, { padding: 60, maxZoom: 18, duration: 0 });
  await new Promise<void>((ok) => carte.once("idle", () => ok()));
  const canvas = carte.getCanvas();
  const image = canvas.toDataURL("image/jpeg", 0.85);
  const h = Math.min(110, (largeur * canvas.height) / canvas.width);
  doc.addImage(image, "JPEG", marge, y, largeur, h);
  y += h + 4;

  ligne(`Contenance cadastrale : ${p.contenance ?? "non renseignée"} m². Surface calculée : ${p.surface_sig_m2} m².`);
  ligne("Zonage", 12, true);
  if (!f.zones.length) ligne("Aucune zone.");
  for (const z of f.zones) ligne(`${z.libelle} (${z.typezone}) ${z.libelong ?? ""} : ${(z.part * 100).toFixed(1)} % de la parcelle. Règlement : ${z.urlfic ?? "non fourni"}`);
  ligne(`Prescriptions (${f.prescriptions.length})`, 12, true);
  for (const x of f.prescriptions) ligne(`${x.typepsc}-${x.stypepsc} ${x.libelle_cnig} : ${x.libelle}${x.txt ? ` (${x.txt})` : ""}`, 9);
  ligne(`Servitudes d'utilité publique (${f.servitudes.length})`, 12, true);
  for (const s of f.servitudes) ligne(`${s.categorie} : ${s.nomsuplitt || "sans libellé"}${s.typeass ? ` (${s.typeass})` : ""}`, 9);
  ligne("Sources", 12, true);
  for (const s of f.sources) ligne(`${s.nom}, ${s.producteur}, ${s.licence}${s.version ? `, version ${s.version}` : ""}.`, 8);
  ligne("Fond de carte : Plan IGN, Licence Ouverte 2.0. Réalisé avec UrbaScope.", 8);
  doc.save(`fiche_${p.idu}.pdf`);
}
