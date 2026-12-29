import { expect, test } from "@playwright/test";

test("autorisations : frise, histogramme et précision", async ({ page }) => {
  await page.goto("./#espace=ads&onglet=autorisations&an=2022&lon=5.73&lat=45.18&z=12.5");
  await expect(page.getByRole("heading", { name: "Droit des sols", exact: true })).toBeVisible();
  const chiffre = page.locator(".chiffre-cle");
  await expect(chiffre).toContainText("logements en 2022");
  const avant = await chiffre.textContent();
  await page.getByLabel(/Année d'autorisation/).fill("2019");
  await expect(page).toHaveURL(/an=2019/);
  await expect(chiffre).not.toHaveText(avant ?? "");
  await page.getByLabel("Commune").selectOption("38229");
  await expect(chiffre).toContainText("Meylan");
  await expect(page.getByRole("cell", { name: "la parcelle" })).toBeVisible();
  await page.getByLabel("Liste").selectOption("demolir");
  await expect(chiffre).toContainText("autorisations en 2019");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/ads-autorisations.png" });
});

test("instruction : dossiers fictifs, filtres et détail", async ({ page }) => {
  await page.goto("./#espace=ads&onglet=instruction&lon=5.75&lat=45.18&z=10.5");
  await expect(page.getByText("Données fictives.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dossiers (400)" })).toBeVisible();
  await page.getByRole("button", { name: /délai à 15 jours/ }).click();
  await expect(page.getByRole("heading", { name: /Dossiers \(\d+\)/ })).not.toHaveText("Dossiers (400)");
  const premier = page.locator(".liste-anomalies li button.lien").first();
  const numero = (await premier.textContent())?.trim() ?? "";
  expect(numero).toMatch(/^(DP|PC|PA|PD) 038 \d{3} \d{2} X\d{4}$/);
  await premier.click();
  const fiche = page.getByRole("region", { name: `Dossier ${numero}` });
  await expect(fiche).toBeVisible();
  await expect(fiche.getByText("fictif", { exact: true })).toBeVisible();
  await expect(fiche.getByText(/R423-23/)).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/ads-instruction.png" });
});

test("renseignements : fiche, alertes de servitude et délais majorés", async ({ page }) => {
  await page.goto("./#espace=ads&onglet=renseignements&lon=5.75&lat=45.18&z=11");
  await page.getByLabel("Parcelle").fill("38185000AC0095");
  await page.getByRole("button", { name: "Afficher" }).click();
  await expect(page).toHaveURL(/idu=38185000AC0095/);
  await expect(page.getByRole("heading", { name: /Grenoble, section AC n° 95/ })).toBeVisible();
  await expect(page.getByText(/Abords d'un monument historique/)).toBeVisible();
  await expect(page.getByText(/Majoration d'un mois appliquée/)).toBeVisible();
  // Permis de construire, autres cas : 3 mois de droit commun, plus 1 mois aux abords d'un monument.
  await expect(page.getByRole("row", { name: /Permis de construire, autres cas 4 mois/ })).toBeVisible();
  await page.getByLabel("Parcelle").fill("38185");
  await page.getByRole("button", { name: "Afficher" }).click();
  await expect(page.getByRole("alert")).toContainText("14 caractères");
  await page.screenshot({ path: "test-results/ads-renseignements.png" });
});
