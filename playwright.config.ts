import { defineConfig, devices } from "@playwright/test";

// Runs against the production build served from /Chess254/, the same path GitHub Pages uses.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  use: { baseURL: "http://localhost:4173/Chess254/" },
  webServer: { command: "npm run build && npx vite preview --port 4173 --strictPort", url: "http://localhost:4173/Chess254/", reuseExistingServer: false, timeout: 120_000 },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
});
