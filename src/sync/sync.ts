import type { Chess254DB, GameRecord, SyncState, TimeClass } from "../db";
import { bookExit, bookInfo, type BookExit, type OpeningIndex } from "../review/openings";
import { parseGame } from "../lib/pgn";
import { fetchArchives, fetchMonth, monthOf, type ChessComGame, type Fetcher, type Sleeper } from "./chesscom";

export interface SyncDeps {
  db: Chess254DB;
  fetcher: Fetcher;
  sleep: Sleeper;
  now: () => number;
  openings: () => Promise<OpeningIndex | null>;
}

export interface SyncResult {
  added: number;
  months: string[];
}

/** How many months to load on first connection. */
const FIRST_MONTHS = 3;

export async function getSyncState(db: Chess254DB): Promise<SyncState | undefined> {
  return db.sync.get("sync");
}

/**
 * Fetch new games. The months fetched are the newest one plus every month since the last
 * successful sync, so a month change, or weeks with the app closed, never skip games.
 * Requests go one at a time. Existing games are never overwritten or deleted, so reviews survive.
 */
export async function syncGames(deps: SyncDeps): Promise<SyncResult> {
  const { db, now } = deps;
  const state = await getSyncState(db);
  if (!state) throw new Error("No chess.com username connected.");
  await db.sync.put({ ...state, lastAttempt: now() });
  try {
    const archives = await fetchArchives(state.username, deps.fetcher, deps.sleep);
    let months: string[];
    if (!state.lastSuccess) {
      months = archives.slice(-FIRST_MONTHS);
    } else {
      const since = monthOf(state.lastSuccess);
      months = archives.filter((m) => m >= since);
      const newest = archives.at(-1);
      if (newest && !months.includes(newest)) months.push(newest);
    }
    const added = await loadMonths(deps, state, months, state.lastSuccess !== undefined);
    const oldest = [state.oldestMonth, ...months].filter((m): m is string => !!m).sort()[0];
    await db.sync.put({ ...state, archives, oldestMonth: oldest, lastAttempt: now(), lastSuccess: now(), lastError: undefined });
    return { added, months };
  } catch (e) {
    await db.sync.put({ ...state, lastAttempt: now(), lastError: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

/** Load the month before the oldest one loaded so far. Returns null when there are no older months. */
export async function loadOlder(deps: SyncDeps): Promise<SyncResult | null> {
  const state = await getSyncState(deps.db);
  if (!state) return null;
  const archives = state.archives ?? (await fetchArchives(state.username, deps.fetcher, deps.sleep));
  const older = archives.filter((m) => !state.oldestMonth || m < state.oldestMonth);
  const month = older.at(-1);
  if (!month) return null;
  // Older games are history, not news: don't mark them "New".
  const added = await loadMonths(deps, state, [month], false);
  await deps.db.sync.put({ ...(await getSyncState(deps.db))!, archives, oldestMonth: month });
  return { added, months: [month] };
}

async function loadMonths(deps: SyncDeps, state: SyncState, months: string[], markNew: boolean): Promise<number> {
  const openings = await deps.openings().catch(() => null);
  let added = 0;
  for (const month of months) {
    const games = await fetchMonth(state.username, month, deps.fetcher, deps.sleep);
    const records = games
      .map((g) => toRecord(g, state.username, openings, deps.now(), markNew))
      .filter((r): r is GameRecord => r !== null);
    if (records.length === 0) continue;
    await deps.db.transaction("rw", deps.db.games, async () => {
      const existing = new Set((await deps.db.games.bulkGet(records.map((r) => r.id))).filter(Boolean).map((r) => r!.id));
      const fresh = records.filter((r) => !existing.has(r.id));
      await deps.db.games.bulkAdd(fresh);
      added += fresh.length;
    });
  }
  return added;
}

const TIME_CLASSES: TimeClass[] = ["bullet", "blitz", "rapid", "daily"];

/** Turn a chess.com game into a stored game. Variants and games without a PGN are skipped. */
export function toRecord(g: ChessComGame, username: string, openings: OpeningIndex | null, now: number, markNew: boolean): GameRecord | null {
  if (g.rules !== "chess" || !g.pgn) return null;
  const me = username.toLowerCase();
  const userColor = g.white.username.toLowerCase() === me ? "w" : g.black.username.toLowerCase() === me ? "b" : null;
  if (!userColor) return null;
  let eco: string | undefined, opening: string | undefined, book: BookExit | undefined;
  if (openings) {
    try {
      const parsed = parseGame(g.pgn);
      const info = bookInfo(openings, parsed.plies.map((p) => p.fenAfter));
      eco = info.opening?.eco;
      opening = info.opening?.name;
      book = bookExit(openings, parsed.plies);
    } catch {
      // A PGN chess.js can't read is still listed; it just has no opening name.
    }
  }
  return {
    id: g.uuid || g.url,
    source: "chesscom",
    url: g.url,
    pgn: g.pgn,
    endTime: g.end_time * 1000,
    timeClass: (TIME_CLASSES as string[]).includes(g.time_class) ? (g.time_class as TimeClass) : "unknown",
    timeControl: g.time_control,
    rated: g.rated,
    white: { username: g.white.username, rating: g.white.rating, result: g.white.result },
    black: { username: g.black.username, rating: g.black.rating, result: g.black.result },
    userColor,
    owner: me,
    eco,
    opening,
    book,
    isNew: markNew,
    addedAt: now,
  };
}

/**
 * Runs syncs so that two never overlap and they start at least a minute apart.
 * Triggers: app opens, returns to the front, comes back online, and every 5 minutes on screen.
 */
export class SyncScheduler {
  private running: Promise<SyncResult | null> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private run: () => Promise<SyncResult>,
    private lastAttempt: () => Promise<number | undefined>,
    private now: () => number,
    readonly minGapMs = 60_000,
    readonly intervalMs = 5 * 60_000,
  ) {}

  /** Start a sync unless one is running or the last one began less than a minute ago. */
  trigger(): Promise<SyncResult | null> {
    if (this.running) return this.running;
    this.running = (async () => {
      const last = await this.lastAttempt();
      if (last !== undefined && this.now() - last < this.minGapMs) return null;
      return await this.run();
    })().finally(() => (this.running = null));
    return this.running;
  }

  get busy() {
    return this.running !== null;
  }

  /** Attach to the page's lifecycle. Returns a function that detaches again. */
  attach(win: Window & typeof globalThis): () => void {
    const onVisible = () => {
      if (win.document.visibilityState === "visible") void this.trigger().catch(() => {});
    };
    const onOnline = () => void this.trigger().catch(() => {});
    win.document.addEventListener("visibilitychange", onVisible);
    win.addEventListener("online", onOnline);
    this.timer = setInterval(onVisible, this.intervalMs);
    onVisible();
    return () => {
      win.document.removeEventListener("visibilitychange", onVisible);
      win.removeEventListener("online", onOnline);
      if (this.timer) clearInterval(this.timer);
    };
  }
}
