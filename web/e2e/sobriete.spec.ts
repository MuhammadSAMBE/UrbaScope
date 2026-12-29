import { expect, test } from "@playwright/test";

test("consommation : carte, destinations et commune choisie", async ({ page }) => {
  await page.goto("./#espace=sobriete&onglet=consommation&lon=5.72&lat=45.15&z=10");
  await expect(page.getByRole("heading", { name: "Sobriété foncière", exact: true })).toBeVisible();
  const chiffre = page.locator(".chiffre-cle");
  await expect(chiffre).toContainText("Métropole");
  await expect(page.getByRole("cell", { name: /Habitat/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Meylan", exact: true }).click();
  await expect(page).toHaveURL(/commune=38229/);
  await expect(chiffre).toContainText("Meylan");
  await page.screenshot({ path: "test-results/sobriete-consommation.png" });
});

test("trajectoire : enveloppe indicative, dépassement et méthode", async ({ page }) => {
  await page.goto("./#espace=sobriete&onglet=trajectoire&commune=38068&lon=5.72&lat=45.15&z=10");
  await expect(page.locator(".chiffre-cle")).toContainText("de l'enveloppe indicative");
  await expect(page.getByText(/dépassement de/)).toBeVisible();
  await expect(page.getByText(/SRADDET puis le SCoT/)).toBeVisible();
  await page.getByLabel("Territoire").selectOption("");
  await expect(page.getByText(/communes ont déjà atteint ou dépassé/)).toBeVisible();
});

test("habitants et textes : recensements et lois citées", async ({ page }) => {
  await page.goto("./#espace=sobriete&onglet=comparaison&commune=38185&lon=5.72&lat=45.15&z=10");
  await expect(page.getByRole("table", { name: /Recensements 2012 et 2023, Grenoble/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Logements/ }).first()).toContainText("+");
  await page.getByRole("tab", { name: "Textes" }).click();
  await expect(page).toHaveURL(/onglet=textes/);
  await expect(page.getByText(/Loi n° 2021-1104 du 22 août 2021, dite Climat et résilience, article 191/)).toBeVisible();
  await expect(page.getByText("en navette, non applicable")).toBeVisible();
});
