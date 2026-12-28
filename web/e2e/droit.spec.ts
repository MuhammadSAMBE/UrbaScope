import { expect, test } from "@playwright/test";

test("fiche parcelle : avis en tête, six blocs, mention", async ({ page }) => {
  await page.goto("/#espace=droit&idu=38185000BE0070&projet=maison");
  await expect(page.getByRole("heading", { name: /Parcelle BE 70, Grenoble/ })).toBeVisible();
  await expect(page.locator(".verdict .verdict-niveau")).toHaveText(/Favorable|Sous conditions|Défavorable|À vérifier/);
  await expect(page.getByRole("note")).toContainText("sans valeur juridique");
  for (const bloc of ["A. Règles du PLUi", "B. Servitudes", "C. Droit de préemption", "D. Risques", "E. Autorisation à prévoir", "F. Ce qui a changé"])
    await expect(page.locator("summary", { hasText: bloc })).toBeVisible();
});

test("autorisation : la clôture en secteur protégé demande une déclaration et signale l'ABF", async ({ page }) => {
  await page.goto("/#espace=droit&idu=38185000BE0070&projet=maison");
  await page.getByRole("radio", { name: /clôture/i }).check();
  await expect(page).toHaveURL(/projet=cloture/);
  const bloc = page.locator("details", { has: page.locator("summary", { hasText: "E. Autorisation à prévoir" }) });
  // Le premier texte en gras du bloc est la formalité ; le tableau Sitadel cite aussi ce type.
  await expect(bloc.locator("p > strong").first()).toHaveText("Déclaration préalable");
  await expect(bloc.getByText(/Architecte des Bâtiments de France/)).toBeVisible();
  await expect(bloc.getByRole("link", { name: /F3131/ })).toHaveAttribute("href", /service-public\.gouv\.fr/);
});

test("ce qui a changé : zonage modifié et parcelles touchées de la commune", async ({ page }) => {
  await page.goto("/#espace=droit&idu=38421000BC0265&projet=maison");
  const bloc = page.locator("details", { has: page.locator("summary", { hasText: "F. Ce qui a changé" }) });
  await expect(bloc.getByText("Zonage modifié")).toBeVisible();
  await expect(bloc.getByRole("cell", { name: /AUCRU10 100 %/ })).toBeVisible();
  await bloc.getByRole("button", { name: /Voir les parcelles touchées/ }).click();
  await expect(bloc.getByText(/parcelle\(s\) avec une règle changée/)).toBeVisible();
  await bloc.locator(".liste-parcelles button").first().click();
  await expect(page).not.toHaveURL(/idu=38421000BC0265/);
});

test("export PDF de la fiche", async ({ page }) => {
  await page.goto("/#espace=droit&idu=38229000AM0124&projet=extension");
  await expect(page.getByRole("heading", { name: /Parcelle AM 124,/ })).toBeVisible();
  const telechargement = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter la fiche en PDF" }).click();
  expect((await telechargement).suggestedFilename()).toBe("fiche_droit_38229000AM0124.pdf");
});
