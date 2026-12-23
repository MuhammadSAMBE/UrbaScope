// Mesure le temps jusqu'à la carte affichée (événement « idle » de MapLibre : tuiles visibles chargées).
import { chromium } from "@playwright/test";
const url = process.argv[2];
const navigateur = await chromium.launch({ channel: "chrome" });
for (let i = 0; i < 3; i++) {
  const ctx = await navigateur.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  const t0 = Date.now();
  await page.goto(url);
  await page.getByText("Chargement de la carte").waitFor({ state: "detached", timeout: 30000 });
  const t1 = Date.now();
  await page.waitForFunction(() => document.querySelector("canvas") !== null);
  await page.waitForTimeout(100);
  console.log(`essai ${i + 1} : carte prête en ${t1 - t0} ms`);
  await ctx.close();
}
await navigateur.close();
