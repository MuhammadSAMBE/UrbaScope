import { expect, test } from "@playwright/test";

test("fiche parcelle : avis, trois points décisifs, reste à vérifier, détail replié", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38185000AB0013&projet=maison");
  await expect(page.getByRole("heading", { name: /Parcelle AB 13, Grenoble/ })).toBeVisible();
  await expect(page.locator(".verdict .verdict-niveau")).toHaveText("Défavorable");
  await expect(page.locator("h3 + .raisons").first().locator("li")).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "Ce qu'il reste à vérifier" })).toBeVisible();
  await expect(page.getByRole("note").first()).toContainText("sans valeur juridique");
  for (const bloc of ["A. Règles du PLUi", "B. Servitudes", "C. Droit de préemption", "D. Risques", "E. Autorisation à prévoir", "F. Ce qui a changé"]) {
    const d = page.locator("details", { has: page.locator("summary", { hasText: bloc }) });
    await expect(d).toBeVisible();
    await expect(d).not.toHaveAttribute("open");
  }
  // Doublons regroupés : trois périmètres I4 sur une ligne.
  await page.locator("summary", { hasText: "B. Servitudes" }).click();
  await expect(page.locator(".servitudes").getByText(/3 périmètres/)).toBeVisible();
});

test("zonage des PPRN : zones du plan, tolérance et parcelle en limite", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38185000AB0013&projet=maison");
  await page.locator("summary", { hasText: "D. Risques" }).click();
  const d = page.locator("details", { has: page.locator("summary", { hasText: "D. Risques" }) });
  await expect(d.getByText(/PPRI Isère amont : zone Bi3 \(100 %\)/)).toBeVisible();
  await expect(d.getByText(/PPRI Drac aval : zone RC5 \(32 %\)/)).toBeVisible();
  await expect(d.getByText(/Limite lue à 2,5 m près/)).toBeVisible();
  await expect(d.getByText(/Seul le plan approuvé fait foi/)).toBeVisible();
  await expect(page.locator(".raisons").getByText(/PPRI Drac aval, parcelle en limite de zone/).first()).toBeVisible();
});

test("libellés bruts rendus lisibles", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38185000AD0300&projet=maison");
  await page.locator("summary", { hasText: "A. Règles du PLUi" }).click();
  await expect(page.locator(".effet strong").filter({ hasText: /^\d+(,\d+)?m$/ })).toHaveCount(0);
  await expect(page.locator(".effet strong", { hasText: /^Hauteur maximale : \d+ m$/ }).first()).toBeVisible();
});

test("sources repliées sous la carte", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38529000AK0002&projet=maison");
  const pied = page.locator("details.pied-carte");
  await expect(pied).toBeVisible();
  await expect(pied).not.toHaveAttribute("open");
  await pied.locator("summary").click();
  await expect(pied.locator("li").first()).toBeVisible();
});

test("autorisation : la clôture en secteur protégé demande une déclaration et signale l'ABF", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38185000BE0070&projet=maison");
  await page.getByRole("radio", { name: /clôture/i }).check();
  await expect(page).toHaveURL(/projet=cloture/);
  const bloc = page.locator("details", { has: page.locator("summary", { hasText: "E. Autorisation à prévoir" }) });
  await bloc.locator("summary").first().click();
  // Le premier texte en gras du bloc est la formalité ; le tableau Sitadel cite aussi ce type.
  await expect(bloc.locator("p > strong").first()).toHaveText("Déclaration préalable");
  await expect(bloc.getByText(/Architecte des Bâtiments de France/)).toBeVisible();
  await expect(bloc.getByRole("link", { name: /F3131/ })).toHaveAttribute("href", /service-public\.gouv\.fr/);
});

test("ce qui a changé : zonage modifié et parcelles touchées de la commune", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38421000BC0265&projet=maison");
  const bloc = page.locator("details", { has: page.locator("summary", { hasText: "F. Ce qui a changé" }) });
  await bloc.locator("summary").first().click();
  await expect(bloc.getByText("Zonage modifié")).toBeVisible();
  await expect(bloc.getByRole("cell", { name: /AUCRU10 100 %/ })).toBeVisible();
  await bloc.getByRole("button", { name: /Voir les parcelles touchées/ }).click();
  await expect(bloc.getByText(/parcelle\(s\) avec une règle changée/)).toBeVisible();
  await bloc.locator(".liste-parcelles button").first().click();
  await expect(page).not.toHaveURL(/idu=38421000BC0265/);
});

test("export PDF de la fiche", async ({ page }) => {
  await page.goto("./#espace=droit&idu=38229000AM0124&projet=extension");
  await expect(page.getByRole("heading", { name: /Parcelle AM 124,/ })).toBeVisible();
  const telechargement = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter la fiche en PDF" }).click();
  expect((await telechargement).suggestedFilename()).toBe("fiche_droit_38229000AM0124.pdf");
});
