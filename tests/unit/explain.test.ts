import { describe, expect, it } from "vitest";
import type { Score } from "../../src/engine/score";
import { parseGame } from "../../src/lib/pgn";
import { classifyMoves } from "../../src/review/classify";
import { explainMove } from "../../src/review/explain";
import type { PositionAnalysis } from "../../src/review/types";

type Rec = [string[], Score, string[]?, Score?] | [];
function analyse(pgn: string, recs: Rec[]) {
  const g = parseGame(pgn);
  const fens = [g.startFen, ...g.plies.map((p) => p.fenAfter)];
  const positions: PositionAnalysis[] = fens.map((fen, i) => {
    const r = recs[i] ?? [];
    const lines = [];
    if (r[0]) lines.push({ pv: r[0], score: r[1]!, depth: 20 });
    if (r[2]) lines.push({ pv: r[2], score: r[3]!, depth: 20 });
    return { fen, lines };
  });
  const moves = classifyMoves({ plies: g.plies, positions, bookPlies: 0 });
  return (i: number) => explainMove(g.plies[i], moves[i], positions[i], positions[i + 1]);
}

describe("explanations say why", () => {
  // 2...Qh4?? hangs the queen; 3.d3 lets it go.
  const say = analyse("1. e4 e5 2. Nf3 Qh4 3. d3 Nc6 *", [
    [["e2e4"], { cp: 30 }, ["d2d4"], { cp: 25 }],
    [["e7e5"], { cp: -30 }, ["c7c5"], { cp: -35 }],
    [["g1f3"], { cp: 35 }, ["f1c4"], { cp: 30 }],
    [["b8c6"], { cp: -30 }, ["d7d6"], { cp: -40 }],
    [["f3h4", "g8f6"], { cp: 900 }, ["f3e5"], { cp: 150 }],
    [["b8c6"], { cp: 20 }, ["h4f2"], { cp: 0 }],
    [["f1e2"], { cp: 0 }],
  ]);
  it("a blunder names the free piece and the better move", () => {
    expect(say(3)).toBe("Qh4 is a blunder. It leaves the queen on h4 hanging: Nxh4 wins it for free. Better was Nc6.");
  });
  it("a miss says what was there", () => {
    expect(say(4)).toBe("d3 is a miss. Nxh4 wins the queen on h4 for free.");
  });
  it("a blunder into a fork names the fork", () => {
    // 1...h6?? ignores the threat: Nc7+ forks the king on e8 and the rook on a8.
    const s2 = analyse('[SetUp "1"]\n[FEN "r3k3/7p/8/3N4/8/8/8/4K3 b - - 0 1"]\n\n1... h6 *', [
      [["e8d7"], { cp: 0 }, ["e8f7"], { cp: -10 }],
      [["d5c7", "e8e7", "c7a8"], { cp: 700 }],
    ]);
    expect(s2(0)).toBe("h6 is a blunder. It allows Nc7+, a knight fork of the king and the rook. Better was Kd7.");
  });
  it("with no tactic, it says what the move did to the game", () => {
    const s3 = analyse("1. e4 e5 *", [
      [["e2e4"], { cp: 30 }, ["d2d4"], { cp: 25 }],
      [["c7c5"], { cp: 300 }, ["e7e6"], { cp: 280 }],
      [["g1f3", "b8c6"], { cp: 400 }],
    ]);
    expect(s3(1)).toMatch(/^e5 is a blunder\. It turns a winning position into a losing one\. The strongest reply is Nf3\. Better was c5\.$/);
  });
});
