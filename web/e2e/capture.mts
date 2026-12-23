// Capture d'écran pour relire le rendu : npx tsx n'est pas requis, Playwright suffit.
import { chromium } from "@playwright/test";
const [url, sortie, l, h] = process.argv.slice(2);
const navigateur = await chromium.launch({ channel: "chrome" });
const page = await navigateur.newPage({ viewport: { width: Number(l ?? 1400), height: Number(h ?? 900) } });
const erreurs: string[] = [];
page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
page.on("response", (r) => r.status() >= 400 && erreurs.push(`${r.status()} ${r.url()}`));
await page.goto(url);
await page.waitForTimeout(6000);
await page.screenshot({ path: sortie });
console.log(erreurs.length ? erreurs.join("\n") : "aucune erreur console");
await navigateur.close();
