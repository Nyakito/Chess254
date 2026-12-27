import { describe, expect, it } from "vitest";
import type { Score } from "../../src/engine/score";
import { parseGame } from "../../src/lib/pgn";
import { buildReview, refreshReview } from "../../src/review/analyse";
import { classifyMoves, gameAccuracy, moveAccuracy } from "../../src/review/classify";
import { REVIEW_SETTINGS } from "../../src/review/settings";
import type { PositionAnalysis } from "../../src/review/types";

/** A recorded engine result: [best move, score, second move, score], scored for the side to move. */
type Rec = [string, Score, string?, Score?] | [];
function positions(fens: string[], recs: Rec[]): PositionAnalysis[] {
  return fens.map((fen, i) => {
    const r = recs[i] ?? [];
    const lines = [];
    if (r[0]) lines.push({ pv: [r[0]], score: r[1]!, depth: 20 });
    if (r[2]) lines.push({ pv: [r[2]], score: r[3]!, depth: 20 });
    return { fen, lines };
  });
}
const fensOf = (g: ReturnType<typeof parseGame>) => [g.startFen, ...g.plies.map((p) => p.fenAfter)];

describe("move labels (recorded engine results)", () => {
  // 2...Qh4?? hangs the queen to Nxh4; 3.d3 lets it go.
  const game = parseGame("1. e4 e5 2. Nf3 Qh4 3. d3 Nc6 *");
  const recs: Rec[] = [
    ["e2e4", { cp: 30 }, "d2d4", { cp: 25 }],
    ["e7e5", { cp: -30 }, "c7c5", { cp: -35 }],
    ["g1f3", { cp: 35 }, "f1c4", { cp: 30 }],
    ["b8c6", { cp: -30 }, "d7d6", { cp: -40 }],
    ["f3h4", { cp: 900 }, "f3e5", { cp: 150 }],
    ["b8c6", { cp: 20 }, "h4f2", { cp: 0 }],
    ["f1e2", { cp: 0 }],
  ];
  const moves = classifyMoves({ plies: game.plies, positions: positions(fensOf(game), recs), bookPlies: 0 });

  it("labels the engine's first choice Best, for White and for Black", () => {
    expect(moves.slice(0, 3).map((m) => m.label)).toEqual(["best", "best", "best"]);
    expect(moves[1].loss).toBe(0);
  });
  it("scores Black's moves from Black's side: hanging the queen is a blunder", () => {
    expect(moves[3].label).toBe("blunder");
    expect(moves[3].before).toBeCloseTo(1 / (1 + Math.exp(0.00368208 * 30)));
    expect(moves[3].after).toBeLessThan(0.05);
    expect(moves[3].best).toBe("b8c6");
  });
  it("Miss: the opponent hangs their queen and I play something else", () => {
    expect(moves[4].label).toBe("miss");
    expect(moves[4].best).toBe("f3h4");
  });
  it("Book comes before everything except Forced", () => {
    const m = classifyMoves({ plies: game.plies, positions: positions(fensOf(game), recs), bookPlies: 4 });
    expect(m.slice(0, 4).map((x) => x.label)).toEqual(["book", "book", "book", "book"]);
    expect(gameAccuracy(game.plies, m).b).toBeCloseTo(m[5].accuracy);
  });
});

describe("loss table", () => {
  const g = parseGame("1. d4 *");
  const at = (cpPlayed: number) =>
    classifyMoves({ plies: g.plies, positions: positions(fensOf(g), [["e2e4", { cp: 0 }], ["e7e5", { cp: -cpPlayed }]]), bookPlies: 0 })[0];
  it.each([
    [-5, "excellent"], [-30, "good"], [-80, "inaccuracy"], [-180, "mistake"], [-400, "blunder"],
  ])("a move worth %i cp less is %s", (cp, label) => {
    expect(at(cp).label).toBe(label);
  });
  it("a move equal to the best is Best", () => expect(at(0).label).toBe("best"));
});

describe("special positions", () => {
  it("Forced: the only legal move", () => {
    const g = parseGame('[FEN "7k/8/p6K/8/8/8/8/6R1 b - - 0 1"]\n[SetUp "1"]\n\n1... a5 *');
    const m = classifyMoves({ plies: g.plies, positions: positions(fensOf(g), [["a6a5", { cp: -2000 }], ["g1g7", { cp: 2000 }]]), bookPlies: 0 });
    expect(m[0].label).toBe("forced");
  });
  it("checkmate is scored from the rules: the mating move wins", () => {
    const g = parseGame("1. f3 e5 2. g4 Qh4# 0-1");
    const recs: Rec[] = [["e2e4", { cp: 30 }], ["e7e5", { cp: -100 }], ["e2e4", { cp: -200 }], ["d8h4", { mate: 1 }], []];
    const m = classifyMoves({ plies: g.plies, positions: positions(fensOf(g), recs), bookPlies: 0 });
    expect(m[3]).toMatchObject({ label: "best", after: 1 });
    expect(m[2].label).toBe("blunder"); // 2.g4?? allows mate
  });
});

describe("accuracy", () => {
  it("is about 100 for no loss and falls with loss", () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 2);
    expect(moveAccuracy(0.1)).toBeLessThan(70);
    expect(moveAccuracy(1)).toBe(0);
  });
});

describe("re-labelling saved reviews", () => {
  it("applies changed settings from stored engine results, without the engine", () => {
    const g = parseGame("1. d4 *");
    const pos = positions(fensOf(g), [["e2e4", { cp: 0 }], ["e7e5", { cp: 60 }]]);
    const review = buildReview("g1", g, pos, { engine: "Stockfish", nodes: 200_000, createdAt: 0 }, null);
    expect(review.moves[0].label).toBe("inaccuracy");
    const tuned = { ...REVIEW_SETTINGS, version: REVIEW_SETTINGS.version + 1, loss: { ...REVIEW_SETTINGS.loss, inaccuracy: 0.2 } };
    expect(refreshReview(review, g, null, tuned).moves[0].label).toBe("inaccuracy");
    const looser = { ...tuned, loss: { ...tuned.loss, good: 0.1 } };
    const r2 = refreshReview(review, g, null, looser);
    expect(r2.moves[0].label).toBe("good");
    expect(r2.settingsVersion).toBe(looser.version);
    expect(r2.positions).toBe(review.positions);
  });
});
