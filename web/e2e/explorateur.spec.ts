import { expect, test } from "@playwright/test";

test("recherche d'une parcelle et ouverture de sa fiche", async ({ page }) => {
  await page.goto("./#espace=explorateur");
  await expect(page.getByRole("heading", { name: "Explorateur du PLUi" })).toBeVisible();
  await page.getByLabel("Adresse, commune ou référence cadastrale").fill("Grenoble AB 12");
  await page.getByRole("option", { name: /Grenoble, section AB, n° 12/ }).click();
  await expect(page.getByRole("heading", { name: /Parcelle AB 12, Grenoble/ })).toBeVisible();
  await expect(page.getByText("Document d'information sans valeur juridique").first()).toBeVisible();
  await expect(page.getByRole("cell", { name: /UV/ })).toBeVisible();
  await expect(page).toHaveURL(/idu=38185000AB0012/);
});

test("le lien partagé rouvre la vue et la fiche", async ({ page }) => {
  await page.goto("./#espace=explorateur&lon=5.72&lat=45.19&z=15&couches=zonage,psc&op=40&tz=U,N&idu=38185000AB0012");
  await expect(page.getByRole("heading", { name: /Parcelle AB 12/ })).toBeVisible();
  await expect(page.getByLabel(/Opacité du zonage : 40 %/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /AUc/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /^Prescriptions$/ })).toBeChecked();
});

test("export PDF de la fiche", async ({ page }) => {
  await page.goto("./#espace=explorateur&lon=5.683&lat=45.2106&z=16&idu=38185000AB0012");
  await expect(page.getByRole("heading", { name: /Parcelle AB 12/ })).toBeVisible();
  const telechargement = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter la fiche en PDF" }).click();
  const fichier = await telechargement;
  expect(fichier.suggestedFilename()).toBe("fiche_38185000AB0012.pdf");
  const chemin = await fichier.path();
  await fichier.saveAs("test-results/fiche.pdf");
  const { statSync } = await import("node:fs");
  expect(statSync(chemin).size).toBeGreaterThan(20_000);
});
