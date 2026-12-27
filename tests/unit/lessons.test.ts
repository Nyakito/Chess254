import { Chess } from "chess.js";
import { afterAll, describe, expect, it } from "vitest";
import { negate, type Score } from "../../src/engine/score";
import { ENDGAME_LESSONS } from "../../src/lessons/endgame";
import { judge, LOST_CP, WON_CP } from "../../src/lessons/judge";
import { lessonFen, MIDDLEGAME_LESSONS } from "../../src/lessons/middlegame";
import { createNodeEngine } from "../support/nodeEngine";

const tasks = ENDGAME_LESSONS.flatMap((l) => l.tasks.map((t, i) => ({ name: `${l.title} ${i + 1}`, ...t })));

describe("endgame lesson positions are legal", () => {
  for (const t of tasks) {
    it(t.name, () => {
      const c = new Chess(t.fen); // throws on a malformed FEN
      const pieces = c.board().flat().filter((p) => p !== null);
      expect(pieces.filter((p) => p.type === "k" && p.color === "w")).toHaveLength(1);
      expect(pieces.filter((p) => p.type === "k" && p.color === "b")).toHaveLength(1);
      // No pawns on the first or last row.
      expect(c.board()[0].concat(c.board()[7]).some((p) => p?.type === "p")).toBe(false);
      for (const color of ["w", "b"] as const) {
        const n = (type: string) => pieces.filter((p) => p.color === color && p.type === type).length;
        expect(n("p")).toBeLessThanOrEqual(8);
        expect(n("p") + Math.max(0, n("q") - 1) + Math.max(0, n("r") - 2) + Math.max(0, n("b") - 2) + Math.max(0, n("n") - 2)).toBeLessThanOrEqual(8);
      }
      // The side not to move can't be in check.
      const [board, turn] = t.fen.split(" ");
      expect(new Chess(`${board} ${turn === "w" ? "b" : "w"} - - 0 1`).isCheck()).toBe(false);
      // No castling or en passant in these endings.
      expect(t.fen.split(" ")[2]).toBe("-");
      expect(t.fen.split(" ")[3]).toBe("-");
      expect(c.isGameOver()).toBe(false);
    });
  }
});

describe("middlegame lesson positions come from legal moves", () => {
  for (const l of MIDDLEGAME_LESSONS) {
    it(l.title, () => {
      const fen = lessonFen(l); // throws on an illegal move
      const c = new Chess(fen);
      for (const sq of [...l.marks, ...l.arrows.flat()]) expect(sq).toMatch(/^[a-h][1-8]$/);
      // Every arrow starts on a piece.
      for (const [from] of l.arrows) expect(c.get(from as never), `${l.title}: no piece on ${from}`).toBeTruthy();
    });
  }
});

describe("Stockfish agrees with each lesson's result", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.terminate());
  const scoreFor = async (fen: string, side: "w" | "b"): Promise<Score> => {
    const r = await engine.analyse(fen, { nodes: 2_000_000, fresh: true });
    const s = r.lines[0].score;
    return fen.split(" ")[1] === side ? s : negate(s);
  };

  it("endgames: wins are won, draws are drawn", async () => {
    for (const t of tasks) {
      const s = await scoreFor(t.fen, t.side);
      if (t.goal.kind === "win") {
        expect(s.mate !== undefined ? s.mate > 0 : s.cp >= 2 * WON_CP, `${t.name}: ${JSON.stringify(s)}`).toBe(true);
      } else {
        expect(s.mate === undefined && Math.abs(s.cp) <= 50, `${t.name}: ${JSON.stringify(s)}`).toBe(true);
      }
    }
  }, 240_000);

  it("middlegames: roughly balanced, so either side can play it out", async () => {
    for (const l of MIDDLEGAME_LESSONS) {
      const s = await scoreFor(lessonFen(l), "w");
      expect(s.mate === undefined && Math.abs(s.cp) <= 100, `${l.title}: ${JSON.stringify(s)}`).toBe(true);
    }
  }, 240_000);
});

describe("judging an endgame lesson", () => {
  const game = (fen: string, moves: string[] = []) => {
    const c = new Chess(fen);
    for (const m of moves) c.move(m);
    return c;
  };
  const win = { kind: "win", until: "mate" } as const;

  it("checkmate passes, being mated fails", () => {
    expect(judge({ goal: win, me: "w", game: game("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", ["Ra8#"]), score: null, myMoves: 1, startQueens: 0 }).state).toBe("passed");
    expect(judge({ goal: { kind: "draw", moves: 10 }, me: "b", game: game("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", ["Ra8#"]), score: null, myMoves: 1, startQueens: 0 }).state).toBe("failed");
  });

  it("stalemate fails a win and passes a draw", () => {
    const stale = game("7k/8/6Q1/8/8/8/8/6K1 b - - 0 1");
    expect(stale.isStalemate()).toBe(true);
    expect(judge({ goal: win, me: "w", game: stale, score: null, myMoves: 5, startQueens: 1 })).toMatchObject({ state: "failed" });
    expect(judge({ goal: { kind: "draw", moves: 12 }, me: "b", game: stale, score: null, myMoves: 5, startQueens: 0 })).toMatchObject({ state: "passed" });
  });

  it("a win slips away below the threshold, and passes on queening while still won", () => {
    const g = game("8/8/4k3/8/8/4K3/4P3/8 w - - 0 1");
    const promote = { kind: "win", until: "promote" } as const;
    expect(judge({ goal: promote, me: "w", game: g, score: { cp: WON_CP - 1 }, myMoves: 1, startQueens: 0 }).state).toBe("failed");
    expect(judge({ goal: promote, me: "w", game: g, score: { mate: 12 }, myMoves: 1, startQueens: 0 }).state).toBe("playing");
    const queened = game("8/4P3/8/8/8/2k5/8/4K3 w - - 0 1", ["e8=Q"]);
    expect(judge({ goal: promote, me: "w", game: queened, score: { mate: 9 }, myMoves: 6, startQueens: 0 }).state).toBe("passed");
    expect(judge({ goal: promote, me: "w", game: queened, score: { cp: 0 }, myMoves: 6, startQueens: 0 }).state).toBe("failed");
  });

  it("noPawns passes once the opponent's pawns are gone", () => {
    const g = game("8/8/8/8/8/8/4k3/Q6K w - - 0 1");
    expect(judge({ goal: { kind: "win", until: "noPawns" }, me: "w", game: g, score: { mate: 10 }, myMoves: 8, startQueens: 1 }).state).toBe("passed");
  });

  it("a draw is held for the lesson's moves, and lost past the threshold", () => {
    const g = game("4k3/7R/r7/4PK2/8/8/8/8 b - - 0 1");
    const draw = { kind: "draw", moves: 15 } as const;
    expect(judge({ goal: draw, me: "b", game: g, score: { cp: -20 }, myMoves: 14, startQueens: 0 }).state).toBe("playing");
    expect(judge({ goal: draw, me: "b", game: g, score: { cp: -20 }, myMoves: 15, startQueens: 0 }).state).toBe("passed");
    expect(judge({ goal: draw, me: "b", game: g, score: { cp: -LOST_CP }, myMoves: 3, startQueens: 0 }).state).toBe("failed");
    expect(judge({ goal: draw, me: "b", game: g, score: { mate: -8 }, myMoves: 3, startQueens: 0 }).state).toBe("failed");
  });
});
