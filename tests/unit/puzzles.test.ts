import { afterEach, describe, expect, it, vi } from "vitest";
import { bandsNear, checkMove, pickPuzzle, solverColor, themeName, type Puzzle, type PuzzleMeta } from "../../src/puzzles/puzzles";
import { expected, newRating, ratePuzzle, rushTarget } from "../../src/puzzles/rating";

// Black's first move b6 is the opponent's; then White has two mates: Qe8# (listed) and Ra8#.
const MATE: Puzzle = { id: "m1", fen: "6k1/1p3ppp/8/8/8/4Q3/5PPP/R5K1 b - - 0 1", moves: ["b7b6", "e3e8"], rating: 900, themes: ["mateIn1", "backRankMate"] };
const AFTER_FIRST = "6k1/5ppp/1p6/8/8/4Q3/5PPP/R5K1 w - - 0 2";

describe("puzzle rules", () => {
  it("the solver plays the side to move after the opponent's first move", () => {
    expect(solverColor(MATE)).toBe("w");
    expect(solverColor({ ...MATE, fen: MATE.fen.replace(" b ", " w ") })).toBe("b");
  });

  it("accepts the listed move and any other checkmate, and nothing else", () => {
    expect(checkMove(MATE, AFTER_FIRST, 1, "e3e8")).toBe("right");
    expect(checkMove(MATE, AFTER_FIRST, 1, "a1a8")).toBe("mate");
    expect(checkMove(MATE, AFTER_FIRST, 1, "e3e7")).toBe("wrong");
    expect(checkMove(MATE, AFTER_FIRST, 1, "a1a9")).toBe("wrong");
  });

  it("counts an auto-queen as the listed under-promotion", () => {
    const p: Puzzle = { ...MATE, moves: ["b7b6", "a7a8n"] };
    expect(checkMove(p, AFTER_FIRST, 1, "a7a8q")).toBe("right");
  });
});

describe("puzzle rating", () => {
  it("rises for a win, falls for a loss, and moves fast at first", () => {
    const r = newRating();
    const win = ratePuzzle(r, 1500, true, 0);
    expect(win.change).toBe(30); // K 60 x (1 - 0.5)
    const loss = ratePuzzle(r, 1500, false, 0);
    expect(loss.change).toBe(-30);
    const settled = ratePuzzle({ ...r, games: 50 }, 1500, true, 0);
    expect(settled.change).toBe(10);
  });

  it("a hard puzzle solved is worth more than an easy one", () => {
    const r = { ...newRating(), games: 30 };
    expect(ratePuzzle(r, 1900, true).change).toBeGreaterThan(ratePuzzle(r, 1100, true).change);
    expect(expected(1500, 1500)).toBeCloseTo(0.5);
  });

  it("keeps one history point per day", () => {
    const day = new Date(2026, 11, 1, 9).getTime();
    let r = newRating();
    r = ratePuzzle(r, 1500, true, day).next;
    r = ratePuzzle(r, 1500, true, day + 3600_000).next;
    r = ratePuzzle(r, 1500, true, day + 86400_000).next;
    expect(r.history.length).toBe(2);
    expect(r.history[1][1]).toBe(r.rating);
  });

  it("Rush gets harder", () => {
    expect(rushTarget(0)).toBe(600);
    expect(rushTarget(20)).toBeGreaterThan(rushTarget(10));
  });
});

describe("picking puzzles", () => {
  const meta: PuzzleMeta = {
    source: "test", themes: ["fork", "pin"], step: 100, total: 4,
    bands: [{ from: 1400, count: 2, bytes: 10 }, { from: 1500, count: 1, bytes: 10 }, { from: 1600, count: 1, bytes: 10 }],
  };
  const files: Record<string, unknown> = {
    "r1400.json": [["a", MATE.fen, "b7b6 e3e8", 1450, [0]], ["b", MATE.fen, "b7b6 e3e8", 1420, [1]]],
    "r1500.json": [["c", MATE.fen, "b7b6 e3e8", 1550, [1]]],
    "r1600.json": [["d", MATE.fen, "b7b6 e3e8", 1620, [0, 1]]],
  };
  afterEach(() => vi.unstubAllGlobals());
  function stubFetch() {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const f = files[url.split("/").pop()!];
      return f ? new Response(JSON.stringify(f)) : new Response("", { status: 404 });
    }));
  }

  it("orders bands nearest first", () => {
    expect(bandsNear(meta, 1580)).toEqual([1500, 1600, 1400]);
  });

  it("picks an unseen puzzle near the rating, with the theme", async () => {
    stubFetch();
    expect((await pickPuzzle(meta, { rating: 1550, seen: new Set() }))?.id).toBe("c");
    expect((await pickPuzzle(meta, { rating: 1610, seen: new Set(["c"]), random: () => 0 }))?.id).toBe("d");
    const fork = await pickPuzzle(meta, { rating: 1550, theme: "fork", seen: new Set(), random: () => 0 });
    expect(fork?.themes).toContain("fork");
    expect(fork?.moves).toEqual(["b7b6", "e3e8"]);
  });

  it("combines themes with +: every one must match", async () => {
    stubFetch();
    expect((await pickPuzzle(meta, { rating: 1450, theme: "fork+pin", seen: new Set() }))?.id).toBe("d");
    expect(themeName("middlegame+sacrifice")).toBe("Middlegame: Sacrifice");
  });

  it("repeats a seen puzzle rather than showing nothing", async () => {
    stubFetch();
    expect((await pickPuzzle(meta, { rating: 1550, theme: "pin", seen: new Set(["b", "c"]) }))?.themes).toContain("pin");
  });
});

describe("special moves in puzzles", () => {
  it("castling, en passant and promotion all play as puzzle moves", async () => {
    const { playLine } = await import("../../src/review/explain");
    // Black's ...d5 is the opponent's move; exd6 en passant is mine.
    const ep: Puzzle = { id: "ep", fen: "4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1", moves: ["d7d5", "e5d6"], rating: 800, themes: [] };
    expect(checkMove(ep, playLine(ep.fen, ["d7d5"])[0].fenAfter, 1, "e5d6")).toBe("right");
    expect(playLine(ep.fen, ep.moves)[1].san).toBe("exd6");
    // Castling queenside, listed as e1c1.
    const castle: Puzzle = { id: "c", fen: "3k4/R7/1R6/8/8/8/8/R3K3 w Q - 0 1", moves: ["b6b7", "d8e8", "e1c1"], rating: 800, themes: [] };
    const steps = playLine(castle.fen, castle.moves);
    expect(steps.map((s) => s.san)).toEqual(["Rbb7", "Ke8", "O-O-O"]);
    // A promotion that mates is accepted even if a different move is listed.
    const promo: Puzzle = { id: "p", fen: "k7/4P3/1K6/8/8/8/8/8 b - - 0 1", moves: ["a8b8", "e7e8q"], rating: 800, themes: [] };
    expect(checkMove(promo, playLine(promo.fen, ["a8b8"])[0].fenAfter, 1, "e7e8q")).toBe("right");
  });
});
