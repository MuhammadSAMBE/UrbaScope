import { defineConfig } from "@playwright/test";

// Chrome du poste (channel « chrome ») : évite de télécharger un navigateur de plus.
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  // Un seul navigateur à la fois : en parallèle, les cartes WebGL saturent la machine et des tests échouent au hasard.
  workers: 1,
  expect: { timeout: 15_000 },
  use: { baseURL: process.env.URBA_URL ?? "http://127.0.0.1:5180", channel: process.env.CI ? undefined : "chrome", viewport: { width: 1400, height: 900 } },
  reporter: [["list"]],
});
