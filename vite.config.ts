/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
// GitHub Pages serves the app from /Chess254/. Using the same base in dev means a broken
// path (engine, icons, puzzle files) shows up locally instead of only after deploying.
// The Android build (mode "android") is served by the app itself from the root, with no
// service worker: its files are already on the phone.
const android = mode === "android";
const base = android ? "/" : "/Chess254/";

return {
  base,
  build: { outDir: android ? "dist-android" : "dist" },
  plugins: [
    react(),
    VitePWA({
      disable: android,
      registerType: "autoUpdate",
      // Puzzle files are left out on purpose: they download only when the user asks.
      includeAssets: ["favicon.ico", "icons/*.png", "engine/*", "data/openings.json", "data/opening-lines.json"],
      manifest: {
        name: "Chess +254",
        short_name: "Chess +254",
        description: "Review your chess.com games and practise. Not affiliated with chess.com.",
        start_url: base,
        scope: base,
        display: "standalone",
        // Share a PGN to the installed app from another app. The app reads ?text= at start-up.
        share_target: { action: base, method: "GET", params: { title: "title", text: "text", url: "url" } },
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
        // Puzzle files are cached as they're played, and all at once by "Download puzzles for
        // offline use", which fills the same cache. Served from it first, refreshed behind.
        runtimeCaching: [{
          urlPattern: /\/puzzles\/[\w-]+\.json$/,
          handler: "StaleWhileRevalidate",
          options: { cacheName: "chess254-puzzles" },
        }],
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
  },
};
});
