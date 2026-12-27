/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages serves the app from /Chess254/. Using the same base in dev means a broken
// path (engine, icons, puzzle files) shows up locally instead of only after deploying.
const base = "/Chess254/";

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      // Puzzle files are left out on purpose: they download only when the user asks.
      includeAssets: ["favicon.ico", "icons/*.png", "engine/*", "data/openings.json"],
      manifest: {
        name: "Chess +254",
        short_name: "Chess +254",
        description: "Review your chess.com games and practise. Not affiliated with chess.com.",
        start_url: base,
        scope: base,
        display: "standalone",
        background_color: "#302e2b",
        theme_color: "#302e2b",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // The engine .wasm (~1.8 MiB) is close to Workbox's 2 MiB default; leave room for engine updates.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ["**/*.{js,css,html,png,ico,wasm,txt}"],
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
  },
});
