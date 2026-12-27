import { useEffect, useSyncExternalStore } from "react";
import { db } from "../db";
import { loadOpenings } from "../review/openings";
import { ChessComError } from "./chesscom";
import { SyncScheduler, getSyncState, loadOlder, syncGames, type SyncDeps } from "./sync";

const deps: SyncDeps = {
  db,
  fetcher: (u, i) => fetch(u, i),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => Date.now(),
  openings: () => loadOpenings(),
};

/** App-wide sync status, so every screen sees the same "syncing…" state. */
let status: { busy: boolean; error: string | null } = { busy: false, error: null };
const listeners = new Set<() => void>();
function setStatus(s: Partial<typeof status>) {
  status = { ...status, ...s };
  listeners.forEach((l) => l());
}

async function runSync() {
  setStatus({ busy: true });
  try {
    const r = await syncGames(deps);
    setStatus({ busy: false, error: null });
    return r;
  } catch (e) {
    setStatus({ busy: false, error: e instanceof ChessComError || e instanceof Error ? e.message : "Sync failed." });
    throw e;
  }
}

export const scheduler = new SyncScheduler(runSync, async () => (await getSyncState(db))?.lastAttempt, () => Date.now());

/** Sync now, unless a sync is running or one started less than a minute ago. */
export function syncNow() {
  return scheduler.trigger().catch(() => null);
}

export async function loadOlderGames() {
  if (scheduler.busy) return null;
  setStatus({ busy: true });
  try {
    const r = await loadOlder(deps);
    setStatus({ busy: false, error: null });
    return r;
  } catch (e) {
    setStatus({ busy: false, error: e instanceof Error ? e.message : "Couldn't load older games." });
    return null;
  }
}

export function useSyncStatus() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => status,
  );
}

/** Mount once: syncs on open, on return to the front, when back online, and every 5 minutes. */
export function useAutoSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    return scheduler.attach(window);
  }, [enabled]);
}
