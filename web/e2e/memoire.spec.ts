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

test("mémoire : la modification n°3 annoncée et constatée, écarts à expliquer", async ({ page }) => {
  await page.goto("./#espace=memoire&avant=20250711&apres=20250926");
  const s = page.locator(".memoire-annonce");
  await expect(s.getByRole("heading", { name: "Modification n°3 : annoncé et constaté" })).toBeVisible();
  await expect(s.locator(".chiffres-ligne dt")).toHaveText(["14", "0", "2"]);
  await expect(s).toContainText("Aucun changement de zone annoncé ni constaté");
  await expect(s.getByRole("link", { name: "GA-1, p. 184" })).toHaveAttribute("href", /Notice_Vol_3_1.*#page=184$/);
  await expect(s).toContainText("À expliquer");
  await s.getByRole("button", { name: "UE1 devient UE1î" }).click();
  await expect(s.getByRole("button", { name: "UE1 devient UE1î" })).toHaveAttribute("aria-pressed", "true");
});

test("mémoire : et après, effectifs sans lien de cause, fenêtre trop courte dite", async ({ page }) => {
  await page.goto("./#espace=memoire&avant=20250711&apres=20250926");
  const s = page.locator(".memoire-apres");
  await expect(s.getByRole("combobox", { name: "Procédure" })).toHaveValue("20250926");
  await expect(s).toContainText("ne montrent pas un effet");
  await expect(s).toContainText("fenêtre trop courte");
  await s.getByRole("combobox", { name: "Procédure" }).selectOption("20221216");
  await expect(s).toContainText("Constructibilité en baisse");
  await expect(s).toContainText("Trop peu");
  await s.getByRole("button", { name: /Sobriété foncière/ }).first().click();
  await expect(page).toHaveURL(/espace=sobriete/);
});
