import { expect, test } from "@playwright/test";

test("accueil : but, frise des 14 versions, chiffres, trois changements réels, recherche", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "UrbaScope", level: 1 })).toBeVisible();
  await expect(page.locator(".but")).toContainText("Six ans de règles d'urbanisme à Grenoble");
  await expect(page.locator(".frise-axe .frise-point")).toHaveCount(14);
  await expect(page.locator(".chiffres dt")).toHaveCount(3);
  await expect(page.locator(".chiffres dt").nth(1)).toHaveText("835 ha");
  await expect(page.locator(".changements-reels button")).toHaveCount(3);
  await expect(page.getByRole("combobox", { name: /Adresse/ })).toBeVisible();
  await page.locator(".changements-reels button", { hasText: "Sassenage" }).click();
  await expect(page).toHaveURL(/espace=memoire.*avant=20251107.*apres=20260305/);
  await expect(page.getByRole("heading", { name: "Du 07/11/2025 au 05/03/2026" })).toBeVisible();
});

test("menu : quatre rubriques, sous-menu dans la rubrique Parcelle", async ({ page }) => {
  await page.goto("./");
  const menu = page.getByRole("navigation", { name: "Rubriques" });
  await expect(menu.getByRole("link")).toHaveText(["Mémoire du PLUi", "Parcelle", "Qualité CNIG", "Territoire"]);
  await menu.getByRole("link", { name: "Territoire" }).click();
  await expect(menu.getByRole("link", { name: "Territoire" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".sous-menu button")).toHaveCount(3);
});
