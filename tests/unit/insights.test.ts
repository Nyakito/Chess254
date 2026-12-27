import { describe, expect, it } from "vitest";
import type { GameRecord } from "../../src/db";
import { moveTimes, parseClocks, parseTimeControl } from "../../src/lib/clock";
import { detectMotif } from "../../src/insights/motifs";
import { findPatterns, solves, type Slip } from "../../src/insights/patterns";
import { formatSeconds } from "../../src/insights/time";
import { weekEnd, weekReport, weekStart } from "../../src/insights/weekly";

describe("clocks", () => {
  const pgn = `[TimeControl "180+2"]\n\n1. e4 {[%clk 0:03:01]} 1... e5 {[%clk 0:02:59.5]} 2. Nf3 {[%clk 0:02:50]} 2... Nc6 {[%clk 0:00:25.1]} 1-0`;
  it("reads the time control and every clock", () => {
    expect(parseTimeControl("180+2")).toEqual({ base: 180, increment: 2 });
    expect(parseTimeControl("600")).toEqual({ base: 600, increment: 0 });
    expect(parseTimeControl("1/86400")).toBeNull();
    expect(parseClocks(pgn, 4)).toEqual([181, 179.5, 170, 25.1]);
    expect(parseClocks(pgn, 5)).toBeNull(); // a clock missing: no guessing
  });
  it("works out time left and time spent, adding the increment back", () => {
    const t = moveTimes([181, 179.5, 170, 25.1], { base: 180, increment: 2 });
    expect(t.map((x) => x.left)).toEqual([180, 180, 181, 179.5]);
    expect(t[0].spent).toBeCloseTo(1);
    expect(t[2].spent).toBeCloseTo(13);
    expect(t[3].spent).toBeCloseTo(156.4);
    expect(formatSeconds(65)).toBe("1 min 05 s");
  });
});

describe("motifs, checked on the board", () => {
  it("knight fork of king and rook", () => {
    expect(detectMotif("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", ["d5c7", "e8d7", "c7a8"], { cp: 500 })).toMatchObject({ motif: "fork", piece: "n", san: "Nc7+", targets: [{ type: "k", square: "e8" }, { type: "r", square: "a8" }] });
  });
  it("skewer: check the king, take the queen behind it", () => {
    expect(detectMotif("8/1q6/8/8/1k6/8/7K/4R3 w - - 0 1", ["e1b1", "b4c5", "b1b7"], { cp: 600 })).toMatchObject({ motif: "skewer", piece: "r", targets: [{ type: "k", square: "b4" }, { type: "q", square: "b7" }] });
  });
  it("a free queen", () => {
    expect(detectMotif("4k3/8/8/8/7q/5N2/8/4K3 w - - 0 1", ["f3h4"], { cp: 900 }).motif).toBe("hanging");
  });
  it("back-rank mate", () => {
    expect(detectMotif("6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1", ["b1b8"], { mate: 1 }).motif).toBe("backRank");
  });
  it("a quiet line that wins nothing is not a tactic", () => {
    expect(detectMotif("4k3/8/8/8/8/8/8/4K3 w - - 0 1", ["e1e2", "e8e7"], { cp: 0 }).motif).toBe("other");
  });
});

describe("patterns and puzzles", () => {
  const slip = (n: number, motif: Slip["motif"], kind: Slip["kind"] = "allowed"): Slip => ({
    id: `g${n}:10`, gameId: `g${n}`, ply: 10, label: "blunder", endTime: n, kind, motif,
    fen: "6k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1", line: ["b1b8"], alsoGood: [], puzzle: true, san: "h6",
  });
  it("finds the most common pattern among recent slips", () => {
    const slips = [slip(1, { motif: "fork", piece: "n" }), slip(2, { motif: "fork", piece: "n" }), slip(3, { motif: "pin", piece: "b" }), slip(4, { motif: "other" })];
    const r = findPatterns(slips, 10);
    expect(r.patterns[0].slips).toHaveLength(2);
    expect(r.headline).toBe("2 of your last 4 mistakes let your opponent play a knight fork.");
  });
  it("accepts the engine's move or any checkmate", () => {
    const s = slip(1, { motif: "backRank" });
    expect(solves(s, "b1b8")).toBe(true);
    expect(solves(s, "b1b7")).toBe(false);
  });
});

describe("weekly stats", () => {
  const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
  let n = 0;
  const g = (end: number, rating: number, tc: GameRecord["timeClass"], result = "win", oppRating = 1200): GameRecord => ({
    id: `g${++n}`, source: "chesscom", pgn: "", endTime: end, timeClass: tc, timeControl: "180", rated: true,
    white: { username: "me", rating, result }, black: { username: "opp", rating: oppRating, result: result === "win" ? "resigned" : "win" },
    userColor: "w", owner: "me", isNew: false, addedAt: 0,
  });

  it("weeks run Monday to Sunday in local time, including games near midnight on Sunday", () => {
    const mon = weekStart(at(2026, 12, 23));
    expect(mon).toBe(at(2026, 12, 21, 0));
    expect(weekStart(at(2026, 12, 27, 23, 59))).toBe(mon);
    expect(weekStart(at(2026, 12, 28, 0, 1))).toBe(weekEnd(mon));
  });
  it("rating change uses the last rated game before the week, per time control, never added together", () => {
    const start = weekStart(at(2026, 12, 23));
    const games = [g(at(2026, 12, 18), 1100, "blitz"), g(at(2026, 12, 22), 1110, "blitz"), g(at(2026, 12, 24), 1125, "blitz", "loss"),
      g(at(2026, 12, 23), 1500, "rapid"), g(at(2026, 12, 27, 23, 50), 1490, "bullet")];
    const r = weekReport(games, new Map(), start);
    expect(r.record).toMatchObject({ total: 4, win: 3, loss: 1 });
    const blitz = r.ratings.find((x) => x.timeClass === "blitz")!;
    expect(blitz).toMatchObject({ from: 1100, to: 1125, change: 25, fromFirstGame: false });
    // A week with one rapid game and nothing earlier: measured from that game, and said so.
    expect(r.ratings.find((x) => x.timeClass === "rapid")).toMatchObject({ change: 0, fromFirstGame: true });
    expect(r.ratings.find((x) => x.timeClass === "bullet")).toBeTruthy();
  });
  it("shows nothing reviewed instead of 0 blunders", () => {
    const start = weekStart(at(2026, 12, 23));
    const r = weekReport([g(at(2026, 12, 23), 1000, "blitz")], new Map(), start);
    expect(r.reviewed).toBe(0);
    expect(r.labels).toBeNull();
  });
});
