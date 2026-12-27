import { readdirSync, readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import type { GameRecord } from "../../src/db";
import { families } from "../../src/openings/lines";
import { moveLabel, myOpenings } from "../../src/openings/mine";
import { bookExit, bookMoves, buildOpeningIndex, buildOpeningLines } from "../../src/review/openings";

const dir = "data/openings";
const tsvs = readdirSync(dir).filter((f) => f.endsWith(".tsv")).map((f) => readFileSync(`${dir}/${f}`, "utf8"));
const index = buildOpeningIndex(tsvs);

function plies(moves: string) {
  const c = new Chess();
  return moves.split(" ").map((san) => { const before = c.fen(); const m = c.move(san); return { san: m.san, fenBefore: before, fenAfter: m.after }; });
}

let n = 0;
/** A made-up game: my colour, my result and the moves. */
function game(color: "w" | "b", result: "win" | "resigned" | "agreed", moves: string, opening: string): GameRecord {
  const me = { username: "me", result }, them = { username: `opp${n}`, result: result === "win" ? "resigned" : result === "agreed" ? "agreed" : "win" };
  return {
    id: `g${n++}`, source: "chesscom", pgn: "", endTime: 1000 - n, timeClass: "blitz", timeControl: "180", rated: true,
    white: color === "w" ? me : them, black: color === "b" ? me : them, userColor: color, owner: "me",
    opening, book: bookExit(index, plies(moves)), isNew: false, addedAt: 0,
  };
}

describe("book exit", () => {
  it("finds the first move out of book and the book moves there", () => {
    // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 are book; 4.Qe2 is not a named line from here.
    const ex = bookExit(index, plies("e4 e5 Nf3 Nc6 Bc4 Bc5 Kf1"));
    expect(ex.plies).toBe(6);
    expect(ex.outSan).toBe("Kf1");
    const alts = bookMoves(index, ex.outFen!);
    expect(alts).toContain("c3");
    expect(alts).not.toContain("Kf1");
  });
});

describe("my openings", () => {
  const games = [
    // As White in the Italian: I leave book with 4.Kf1 twice, my opponent once with 3...a6?!
    game("w", "win", "e4 e5 Nf3 Nc6 Bc4 Bc5 Kf1", "Italian Game: Giuoco Piano"),
    game("w", "resigned", "e4 e5 Nf3 Nc6 Bc4 Bc5 Kf1", "Italian Game: Giuoco Piano"),
    game("w", "agreed", "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Rb8", "Italian Game: Two Knights Defense, Modern Bishop's Opening"),
    // As Black, the Sicilian: a different group from the Sicilian as White.
    game("b", "win", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Kd2", "Sicilian Defense: Najdorf Variation"),
    game("w", "win", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Kd2", "Sicilian Defense: Najdorf Variation"),
  ];
  const list = myOpenings(games);

  it("groups by my colour and family", () => {
    expect(list.map((o) => `${o.color} ${o.family} ${o.games}`)).toEqual(["w Italian Game 3", "b Sicilian Defense 1", "w Sicilian Defense 1"]);
  });

  it("counts results and score", () => {
    const it0 = list[0];
    expect(it0.record).toEqual({ win: 1, draw: 1, loss: 1 });
    expect(it0.score).toBeCloseTo(0.5);
    expect(it0.variations[0]).toMatchObject({ name: "Italian Game: Giuoco Piano", games: 2 });
    expect(it0.course?.id).toBe("italian");
  });

  it("says who left book and where I usually do", () => {
    const it0 = list[0];
    expect(it0.leftByMe).toBe(2);
    expect(it0.leftByOpponent).toBe(1);
    expect(it0.usualDeviation).toMatchObject({ san: "Kf1", ply: 7, count: 2 });
    expect(moveLabel(7, "Kf1")).toBe("4.Kf1");
    expect(moveLabel(8, "Kf8")).toBe("4...Kf8");
    // As Black in the Sicilian, White's 6.Kd2 is my opponent leaving book; as White it's me.
    expect(list[1]).toMatchObject({ leftByMe: 0, leftByOpponent: 1, course: { id: "sicilian" } });
    expect(list[2]).toMatchObject({ leftByMe: 1, leftByOpponent: 0, course: null });
  });
});

describe("browse", () => {
  const lines = buildOpeningLines(tsvs);
  it("has every line, searchable by name, ECO and moves", () => {
    expect(lines.length).toBeGreaterThan(3000);
    expect(families(lines, "najdorf")[0].name).toBe("Sicilian Defense");
    expect(families(lines, "B90").every((f) => f.lines.every((i) => lines[i][0] === "B90"))).toBe(true);
    expect(families(lines, "e4 c6")[0].name).toBe("Caro-Kann Defense");
  });
});
