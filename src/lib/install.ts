import { useSyncExternalStore } from "react";
import { isNative } from "./native";

/**
 * "Install app" in a browser. Chrome offers it once with beforeinstallprompt, early, so the
 * offer is kept from start-up until I tap the button. Never shown in the Android app or once
 * installed.
 */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let offer: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

export function listenForInstall() {
  if (isNative()) return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    offer = e as InstallPrompt;
    changed();
  });
  window.addEventListener("appinstalled", () => { offer = null; changed(); });
}

export const isInstalled = () => isNative() || window.matchMedia?.("(display-mode: standalone)").matches;

export function useInstallOffer(): (() => Promise<void>) | null {
  const o = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => offer);
  if (!o || isInstalled()) return null;
  return async () => {
    await o.prompt();
    await o.userChoice;
    offer = null;
    changed();
  };
}
