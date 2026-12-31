import { expect, test } from "@playwright/test";

test("filtre par gravité et par règle, liste liée à la carte", async ({ page }) => {
  await page.goto("./#espace=controle&lon=5.73&lat=45.17&z=11");
  await expect(page.getByRole("heading", { name: "Contrôle CNIG" })).toBeVisible();
  await expect(page.getByText("Document d'information sans valeur juridique").first()).toBeVisible();
  await page.getByRole("button", { name: /^Information/ }).click();
  await expect(page).toHaveURL(/grav=information/);
  await expect(page.getByRole("heading", { name: /Anomalies \(18\)/ })).toBeVisible();
  await page.getByRole("button", { name: /^Information/ }).click();
  await page.getByRole("button", { name: "Z05", exact: true }).click();
  await expect(page).toHaveURL(/regle=Z05/);
  await expect(page.getByRole("heading", { name: /Anomalies \(3\)/ })).toBeVisible();
  await expect(page.getByText(/Fondement : §4.1/)).toBeVisible();
  await page.locator(".liste-anomalies button").first().click();
  await expect.poll(async () => page.evaluate(() => location.hash)).toMatch(/z=1[6-8]/);
  await page.screenshot({ path: "test-results/controle-z05.png" });
});

test("règle systématique signalée sans recopier la couche", async ({ page }) => {
  await page.goto("./#espace=controle&jeu=plui&regle=Z06");
  await expect(page.getByText(/touche les 2.808 objets de ZONE_URBA/)).toBeVisible();
});

test("jeu de test : une anomalie par règle et export CSV", async ({ page }) => {
  await page.goto("./#espace=controle&jeu=test_erreurs&lon=5.83&lat=45.12&z=13");
  await expect(page.getByText(/Données fictives construites pour tester les règles/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /Anomalies \(46\)/ })).toBeVisible();
  const telechargement = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV des anomalies filtrées" }).click();
  const fichier = await telechargement;
  expect(fichier.suggestedFilename()).toBe("anomalies_test_erreurs.csv");
  await fichier.saveAs("test-results/anomalies_test.csv");
  const fs = await import("node:fs/promises");
  const lignes = (await fs.readFile("test-results/anomalies_test.csv", "utf-8")).trim().split("\n");
  expect(lignes.length).toBe(47);
  await page.screenshot({ path: "test-results/controle-test.png" });
});

test("migration : rapport et curseur avant après", async ({ page }) => {
  await page.goto("./#espace=controle&onglet=migration&lon=5.72&lat=45.19&z=14");
  await expect(page.getByRole("heading", { name: "Table de correspondance" })).toBeVisible();
  await expect(page.getByText(/27.915 anomalies avant, 3.730 après/)).toBeVisible();
  await page.getByRole("button", { name: "M14", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Journal M14 \(586 lignes/ })).toBeVisible();
  await page.getByRole("button", { name: "Comparer avant et après sur la carte" }).click();
  const dialogue = page.getByRole("dialog", { name: "Comparaison avant et après migration" });
  await expect(dialogue).toBeVisible();
  await page.getByLabel("Position du curseur").fill("30");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "test-results/controle-comparaison.png" });
  await page.keyboard.press("Escape");
  await expect(dialogue).toBeHidden();
});

test("contrôle : les 14 versions, anomalies apparues et corrigées, règles écartées", async ({ page }) => {
  await page.goto("./#espace=controle&onglet=versions");
  await expect(page.getByText("Les 14 versions sont contrôlées")).toBeVisible();
  await page.getByRole("button", { name: "15/01/2025" }).click();
  const detail = page.getByRole("heading", { name: "Version du 15/01/2025, par règle" });
  await expect(detail).toBeVisible();
  await expect(page.getByRole("cell", { name: /^Z11/ })).toBeVisible();
  await expect(page.getByText("12 règles écartées de la comparaison")).toBeVisible();
});
