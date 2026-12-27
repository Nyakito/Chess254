import "fake-indexeddb/auto";
import { readFileSync, readdirSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { Chess254DB } from "../../src/db";
import { buildOpeningIndex } from "../../src/review/openings";
import type { ChessComGame } from "../../src/sync/chesscom";
import { fetchPlayer } from "../../src/sync/chesscom";
import { SyncScheduler, loadOlder, syncGames, type SyncDeps } from "../../src/sync/sync";

const ME = "Test_Player"; // made-up account
let seq = 0;
function game(month: string, opts: Partial<ChessComGame> & { day?: number } = {}): ChessComGame {
  const [y, m] = month.split("/").map(Number);
  const id = ++seq;
  return {
    url: `https://www.chess.com/game/live/${id}`,
    uuid: `uuid-${id}`,
    pgn: `[White "${ME}"]\n[Black "opp${id}"]\n[Result "1-0"]\n\n1. e4 c5 2. Nf3 d6 1-0`,
    end_time: Date.UTC(y, m - 1, opts.day ?? 10) / 1000,
    time_control: "180",
    time_class: "blitz",
    rules: "chess",
    rated: true,
    white: { username: ME, rating: 1200, result: "win" },
    black: { username: `opp${id}`, rating: 1180, result: "resigned" },
    ...opts,
  };
}

/** A fake api.chess.com: months of games, request log, and optional 429s. */
class FakeChessCom {
  months = new Map<string, ChessComGame[]>();
  requests: string[] = [];
  rateLimitNext = 0;
  fetcher = async (url: string) => {
    this.requests.push(url.replace("https://api.chess.com/pub/player/test_player", ""));
    if (this.rateLimitNext > 0) {
      this.rateLimitNext--;
      return new Response("", { status: 429 });
    }
    if (url.endsWith("/test_player")) return Response.json({ username: ME });
    if (url.endsWith("/games/archives"))
      return Response.json({ archives: [...this.months.keys()].sort().map((m) => `https://api.chess.com/pub/player/test_player/games/${m}`) });
    const m = /games\/(\d{4}\/\d{2})$/.exec(url);
    if (m && this.months.has(m[1])) return Response.json({ games: this.months.get(m[1]) });
    return new Response("not found", { status: 404 });
  };
  add(month: string, ...games: ChessComGame[]) {
    this.months.set(month, [...(this.months.get(month) ?? []), ...games]);
  }
}

let db: Chess254DB;
let api: FakeChessCom;
let clock: number;
let deps: SyncDeps;

beforeEach(async () => {
  db = new Chess254DB(`test-${Math.random()}`);
  api = new FakeChessCom();
  clock = Date.UTC(2026, 11, 20);
  deps = { db, fetcher: api.fetcher, sleep: async () => {}, now: () => clock, openings: async () => null };
  await db.sync.put({ key: "sync", username: ME });
});

describe("chess.com sync", () => {
  it("first connection loads the latest 3 months, without marking them new", async () => {
    for (const m of ["2026/08", "2026/09", "2026/10", "2026/11", "2026/12"]) api.add(m, game(m));
    const r = await syncGames(deps);
    expect(r.months).toEqual(["2026/10", "2026/11", "2026/12"]);
    expect(await db.games.count()).toBe(3);
    expect((await db.games.toArray()).every((g) => !g.isNew)).toBe(true);
  });

  it("adds new games as New, with no duplicates, and keeps reviews", async () => {
    api.add("2026/12", game("2026/12"));
    await syncGames(deps);
    const first = (await db.games.toArray())[0];
    await db.reviews.put({ gameId: first.id, engine: "x", nodes: 1, positions: [], createdAt: 0, settingsVersion: 1, moves: [], accuracy: { w: 90, b: 80 } });
    api.add("2026/12", game("2026/12", { day: 21 }));
    clock += 10 * 60_000;
    const r = await syncGames(deps);
    expect(r.added).toBe(1);
    expect(await db.games.count()).toBe(2);
    expect((await db.games.toArray()).filter((g) => g.isNew)).toHaveLength(1);
    expect(await db.reviews.get(first.id)).toBeDefined();
  });

  it("fetches across a month change", async () => {
    api.add("2026/11", game("2026/11", { day: 29 }));
    clock = Date.UTC(2026, 10, 30, 23, 0);
    await syncGames(deps);
    api.add("2026/11", game("2026/11", { day: 30 })); // finished just before midnight, published late
    api.add("2026/12", game("2026/12", { day: 1 }));
    clock = Date.UTC(2026, 11, 1, 9, 0);
    api.requests = [];
    const r = await syncGames(deps);
    expect(r.months).toEqual(["2026/11", "2026/12"]);
    expect(r.added).toBe(2);
  });

  it("catches up after the app was closed for weeks", async () => {
    api.add("2026/09", game("2026/09"));
    clock = Date.UTC(2026, 8, 15);
    await syncGames(deps);
    api.add("2026/09", game("2026/09", { day: 25 }));
    api.add("2026/10", game("2026/10"));
    api.add("2026/12", game("2026/12"));
    clock = Date.UTC(2026, 11, 20);
    const r = await syncGames(deps);
    expect(r.months).toEqual(["2026/09", "2026/10", "2026/12"]);
    expect(await db.games.count()).toBe(4);
  });

  it("skips variants and keeps the right colour", async () => {
    api.add("2026/12",
      game("2026/12", { rules: "chess960" }),
      game("2026/12", { white: { username: "someone", rating: 1500 }, black: { username: ME.toLowerCase(), rating: 1210, result: "win" } }),
    );
    await syncGames(deps);
    const games = await db.games.toArray();
    expect(games).toHaveLength(1);
    expect(games[0].userColor).toBe("b");
  });

  it("names the opening from the openings data", async () => {
    const tsvs = readdirSync("data/openings").map((f) => readFileSync(`data/openings/${f}`, "utf8"));
    const idx = buildOpeningIndex(tsvs);
    api.add("2026/12", game("2026/12"));
    await syncGames({ ...deps, openings: async () => idx });
    const g = (await db.games.toArray())[0];
    expect(g.opening).toMatch(/^Sicilian Defense/);
    expect(g.eco).toMatch(/^B/);
  }, 30_000); // builds the whole openings index, slow on a busy CI machine

  it("waits and retries on 429, longer each time", async () => {
    const waits: number[] = [];
    api.add("2026/12", game("2026/12"));
    api.rateLimitNext = 2;
    await syncGames({ ...deps, sleep: async (ms) => void waits.push(ms) });
    expect(waits).toEqual([2000, 4000]);
    expect(await db.games.count()).toBe(1);
  });

  it("an unknown username gives a clear message", async () => {
    await expect(fetchPlayer("nobody_here", async () => new Response("", { status: 404 }), async () => {})).rejects.toThrow("No chess.com player with that username.");
  });

  it("a network failure is recorded and saved games stay", async () => {
    api.add("2026/12", game("2026/12"));
    await syncGames(deps);
    clock += 120_000;
    await expect(syncGames({ ...deps, fetcher: async () => { throw new TypeError("offline"); } })).rejects.toThrow(/internet/);
    expect((await db.sync.get("sync")) as { lastError?: string }).toMatchObject({ lastError: expect.stringMatching(/internet/) });
    expect(await db.games.count()).toBe(1);
  });

  it("loads older months on request", async () => {
    for (const m of ["2026/07", "2026/09", "2026/10", "2026/11", "2026/12"]) api.add(m, game(m));
    await syncGames(deps);
    expect((await loadOlder(deps))?.months).toEqual(["2026/09"]);
    expect((await loadOlder(deps))?.months).toEqual(["2026/07"]);
    expect(await loadOlder(deps)).toBeNull();
    expect(await db.games.count()).toBe(5);
  });
});

describe("SyncScheduler", () => {
  it("never runs two syncs at once and waits a minute between them", async () => {
    let now = 0, runs = 0, last: number | undefined;
    let release!: () => void;
    const s = new SyncScheduler(
      () => { runs++; last = now; return new Promise((r) => (release = () => r({ added: 0, months: [] }))); },
      async () => last,
      () => now,
    );
    const a = s.trigger(), b = s.trigger();
    expect(a).toBe(b);
    await new Promise((r) => setTimeout(r));
    release();
    await a;
    now = 30_000;
    expect(await s.trigger()).toBeNull();
    now = 61_000;
    const c = s.trigger();
    await new Promise((r) => setTimeout(r));
    release();
    await c;
    expect(runs).toBe(2);
  });
});
