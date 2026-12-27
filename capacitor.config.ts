import type { CapacitorConfig } from "@capacitor/cli";

// The Android app bundles the whole web app, so it works offline from the first launch and
// doesn't need Chrome: it runs in Android's built-in WebView.
const config: CapacitorConfig = {
  appId: "io.github.nyakito.chess254",
  appName: "Chess +254",
  webDir: "dist-android",
  android: {
    backgroundColor: "#2b2926",
  },
  server: {
    androidScheme: "https",
  },
};

export default config;
