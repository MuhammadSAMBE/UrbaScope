import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// En mode démo, le site est servi par GitHub Pages sous /UrbaScope/.
export default defineConfig(({ mode }) => ({
  base: mode === "demo" ? (process.env.URBA_BASE ?? "/UrbaScope/") : "/",
  plugins: [react()],
  server: { host: "127.0.0.1" },
  build: { outDir: "dist", chunkSizeWarningLimit: 1500 },
  test: { include: ["src/**/*.test.ts"] },
}));
