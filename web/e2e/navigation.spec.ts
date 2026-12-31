import { expect, test } from "@playwright/test";

const accueil = (page: import("@playwright/test").Page) => page.getByRole("heading", { name: "UrbaScope", level: 1 });

test("le nom UrbaScope ramène à l'accueil", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38529000AK0002&projet=maison");
  await expect(page.getByRole("heading", { name: /Parcelle AK 2/ })).toBeVisible();
  await page.getByRole("link", { name: "UrbaScope" }).click();
  await expect(accueil(page)).toBeVisible();
  await expect(page.locator(".menu a[aria-current]")).toHaveCount(0);
});

test("un lien collé dans l'onglet ouvert est relu", async ({ page }) => {
  await page.goto("./");
  await expect(accueil(page)).toBeVisible();
  await page.evaluate(() => { location.hash = "#espace=droit&idu=38185000AB0013&projet=maison"; });
  await expect(page.getByRole("heading", { name: /Parcelle AB 13, Grenoble/ })).toBeVisible();
  await expect(page.locator(".verdict .verdict-niveau")).toHaveText("Défavorable");
});

test("le bouton Retour revient à la vue précédente", async ({ page }) => {
  await page.goto("./");
  await page.locator(".changements-reels button", { hasText: "Domène" }).click();
  await expect(page.getByRole("heading", { name: "Du 08/03/2024 au 15/01/2025" })).toBeVisible();
  await page.goBack();
  await expect(accueil(page)).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("heading", { name: "Du 08/03/2024 au 15/01/2025" })).toBeVisible();
});

test("le bouton Guide ouvre le guide, son exemple ouvre une fiche", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Guide" }).click();
  const guide = page.getByRole("dialog", { name: "Guide" });
  await expect(guide).toBeVisible();
  await expect(guide.locator(".guide-avis li")).toHaveCount(4);
  await expect(guide).toContainText("sans valeur juridique");
  await page.keyboard.press("Escape");
  await expect(guide).toBeHidden();
  await page.getByRole("button", { name: "Guide" }).click();
  await guide.getByRole("button", { name: /Vaulnaveys-le-Haut, AK 2/ }).click();
  await expect(guide).toBeHidden();
  await expect(page.getByRole("heading", { name: /Parcelle AK 2/ })).toBeVisible();
});

test("les étiquettes d'avis ne ressemblent pas à des boutons", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38185000AB0013&projet=maison");
  const etiquette = page.locator(".raisons .etiquette").first();
  await expect(etiquette).toBeVisible();
  expect(await etiquette.evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe("none");
});

test("chaque espace dit sa question et son public", async ({ page }) => {
  for (const [espace, question] of [["memoire", "Comment les règles ont-elles changé"], ["explorateur", "Quelle règle s'applique ici ?"], ["controle", "conforme"], ["foncier", "à quel prix"],
    ["ads", "Que construit-on"], ["sobriete", "consommé"], ["droit", "Que peut-on faire"]]) {
    await page.goto(`./#espace=${espace}`);
    await expect(page.locator(".question").first()).toContainText(question);
    await expect(page.locator(".question").first()).toContainText("Pour :");
  }
});

test("« Pourquoi ? » se déplie et cite sa source", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38529000AK0002&projet=maison");
  const p = page.locator(".fiche > details.pourquoi").first();
  await p.locator("summary").click();
  await expect(p).toHaveAttribute("open");
  await expect(p).toContainText("Source :");
});
