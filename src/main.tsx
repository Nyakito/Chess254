import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { App as NativeApp } from "@capacitor/app";
import { isNative } from "./lib/native";
import { listenForShares } from "./lib/share";
import { listenForInstall } from "./lib/install";

// Android's back button walks back through the app's screens, and closes it from the home screen.
if (isNative()) {
  void NativeApp.addListener("backButton", () => {
    if (location.hash && location.hash !== "#/") history.back();
    else void NativeApp.exitApp();
  });
}

listenForShares();
listenForInstall();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
