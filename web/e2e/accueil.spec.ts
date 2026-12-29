import { expect, test } from "@playwright/test";

test("accueil : but, recherche, trois exemples, trois chiffres de la base", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "UrbaScope", level: 1 })).toBeVisible();
  await expect(page.getByRole("combobox", { name: /Adresse/ })).toBeVisible();
  await expect(page.locator(".exemples button")).toHaveCount(3);
  await expect(page.locator(".chiffres dt")).toHaveCount(3);
  await expect(page.locator(".chiffres dt").first()).toHaveText(/^\d[\d\s\u202f]*$/);
  await page.locator(".exemples button", { hasText: "Vaulnaveys-le-Haut, AK 2" }).click();
  await expect(page).toHaveURL(/espace=droit/);
  await expect(page.getByRole("heading", { name: /Parcelle AK 2, Vaulnaveys-le-Haut/ })).toBeVisible();
});

test("menu : seuls les espaces terminés", async ({ page }) => {
  await page.goto("./");
  const options = page.locator("#choix-espace option");
  await expect(options).toHaveCount(7);
  await expect(options.filter({ hasText: /en cours/ })).toHaveCount(0);
});
