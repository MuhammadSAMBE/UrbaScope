import { expect, test, type Page } from "@playwright/test";

// La démo locale (vite preview) et la démo en ligne servent les mêmes fichiers statiques, sans API.
const demo = () => /4173|github\.io/.test(process.env.URBA_URL ?? "");

test("prix DVF : choroplèthe, tableau et courbe liés", async ({ page }) => {
  await page.goto("./#espace=foncier&onglet=prix&lon=5.75&lat=45.17&z=10.5");
  await expect(page.getByRole("heading", { name: "Foncier", exact: true })).toBeVisible();
  await expect(page.getByText("Aucune vente individuelle n'est affichée.")).toBeVisible();
  await page.getByLabel("Type de bien").selectOption("maison");
  await expect(page).toHaveURL(/typo=maison/);
  await expect(page.getByText(/moins de 5 ventes \(\d+ communes\)/)).toBeVisible();
  await page.getByRole("button", { name: /Meylan/ }).click();
  await expect(page).toHaveURL(/commune=38229/);
  await expect(page.locator(".courbe svg")).toBeVisible();
  await page.getByLabel("Période").selectOption("2024");
  await expect(page).toHaveURL(/an=2024/);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "test-results/foncier-prix.png" });
});

test("potentiel : curseurs, hypothèses et parcelles", async ({ page }) => {
  await page.goto("./#espace=foncier&onglet=potentiel&lon=5.7790&lat=45.2090&z=15");
  await expect(page.getByText(/Potentiel à vérifier/).first()).toBeVisible();
  const resultat = page.locator(".chiffre-cle");
  await expect(resultat).toContainText("parcelles");
  const avant = await resultat.textContent();
  // La justification du seuil est repliée sous « Pourquoi ? ».
  await page.locator("details.pourquoi summary").first().click();
  await expect(page.getByText(/65 % des logements/)).toBeVisible();
  const curseur = page.getByLabel(/Surface minimale/);
  await curseur.focus();
  for (let i = 0; i < 4; i++) await curseur.press("ArrowRight");
  await expect(page).toHaveURL(/pf=600,5,20,10/);
  await expect(resultat).not.toHaveText(avant ?? "");
  await page.getByRole("button", { name: "Revenir aux hypothèses par défaut" }).click();
  await expect(resultat).toHaveText(avant ?? "");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/foncier-potentiel.png" });
});

async function tracer(page: Page, points: [number, number][]) {
  const carte = page.locator(".carte-fond canvas");
  const boite = (await carte.boundingBox())!;
  for (const [x, y] of [...points, points[0]]) {
    await page.mouse.click(boite.x + x, boite.y + y);
    await page.waitForTimeout(150);
  }
}

test("secteurs : deux contours dessinés et comparés", async ({ page }) => {
  await page.goto("./#espace=foncier&onglet=secteurs&lon=5.7300&lat=45.1850&z=14");
  await page.getByRole("button", { name: /Dessiner le secteur A/ }).click();
  await tracer(page, [[300, 250], [500, 250], [500, 450], [300, 450]]);
  await expect(page.getByRole("columnheader", { name: "Secteur A" })).toBeVisible();
  await page.getByRole("button", { name: /Dessiner le secteur B/ }).click();
  await tracer(page, [[600, 250], [800, 250], [800, 450], [600, 450]]);
  await expect(page.getByRole("columnheader", { name: "Secteur B" })).toBeVisible();
  if (demo()) {
    await expect(page.getByText(/Démo : seul le potentiel est calculé/)).toBeVisible();
  } else {
    await expect(page.getByRole("cell", { name: /Appartements anciens/ })).toBeVisible();
    await expect(page.getByRole("cell", { name: /€\/m²/ }).first()).toBeVisible();
  }
  await page.screenshot({ path: "test-results/foncier-secteurs.png" });
});
