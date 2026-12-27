import { KeepAwake } from "@capacitor-community/keep-awake";
import { isNative } from "./native";

/** Keep the screen on while a long review runs. Returns a function that lets it sleep again. */
export async function keepAwake(): Promise<() => void> {
  if (isNative()) {
    await KeepAwake.keepAwake().catch(() => {});
    return () => void KeepAwake.allowSleep().catch(() => {});
  }
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<{ release(): Promise<void> }> } };
    if (!nav.wakeLock) return () => {};
    let lock = await nav.wakeLock.request("screen");
    // The lock drops when the app goes to the background; take it again on return.
    const again = async () => {
      if (document.visibilityState === "visible") lock = await nav.wakeLock!.request("screen").catch(() => lock);
    };
    document.addEventListener("visibilitychange", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      void lock.release().catch(() => {});
    };
  } catch {
    return () => {};
  }
}
