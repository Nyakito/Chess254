/** Keep the screen on while a long review runs, where the browser supports it. */
export async function keepAwake(): Promise<() => void> {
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
