import { expect, test } from "@playwright/test";

test("mémoire : deux dates, nature des changements, procédures et bilan par commune", async ({ page }) => {
  await page.goto("./#espace=memoire&avant=20220422&apres=20221216");
  await expect(page.getByRole("heading", { name: "Mémoire du PLUi", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Du 22/04/2022 au 16/12/2022" })).toBeVisible();
  await expect(page.locator(".chiffres-ligne dt").first()).toHaveText("274,8 ha");
  await expect(page.locator(".tableau-memoire").first()).toContainText("Constructibilité en baisse");
  await expect(page.locator(".memoire")).toContainText("Modification n°1");
  await expect(page.locator(".memoire")).toContainText("Saint-Martin-d'Hères");
  await expect(page.locator(".memoire .mention")).toContainText("sans valeur juridique");
});

test("mémoire : un point de la frise compare à la version d'avant, un zonage identique est dit inchangé", async ({ page }) => {
  await page.goto("./#espace=memoire&avant=20200528&apres=20260915");
  await page.getByRole("button", { name: /^22\/04\/2022/ }).click();
  await expect(page).toHaveURL(/avant=20210702&apres=20220422/);
  await expect(page.locator(".memoire")).toContainText("Zonage inchangé");
  await expect(page.locator(".memoire")).toContainText("ont pu changer");
});

test("mémoire : un dépôt double est signalé avec la règle retenue", async ({ page }) => {
  await page.goto("./#espace=memoire&avant=20250926&apres=20251107");
  await expect(page.locator(".memoire")).toContainText("UrbaScope retient le dernier");
  await expect(page.locator(".memoire")).toContainText("05/03/2026");
});

test("mémoire : l'histoire d'une parcelle mène à sa fiche", async ({ page }) => {
  await page.goto("./#espace=memoire&avant=20220422&apres=20221216&idu=38421000AN0753");
  const h = page.locator(".histoire");
  await expect(h.getByRole("heading", { name: "Parcelle AN 753, Saint-Martin-d'Hères" })).toBeVisible();
  await expect(h).toContainText("UD1");
  await expect(h).toContainText("UD2");
  await expect(h).toContainText("constructibilité en baisse sur 100 %");
  await h.getByRole("button", { name: "Ouvrir la fiche de la parcelle" }).click();
  await expect(page).toHaveURL(/espace=droit/);
});
