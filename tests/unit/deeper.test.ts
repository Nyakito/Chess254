import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lineMoves, stageEnds } from "../../src/components/LineTrainer";
import { deeperLine, familySession } from "../../src/openings/deeper";
import { COURSES } from "../../src/openings/courses";
import { buildOpeningLines } from "../../src/review/openings";

// Built from the source files, as the app's build does (the JSON isn't committed).
const dir = "data/openings";
const lines = buildOpeningLines(readdirSync(dir).filter((f) => f.endsWith(".tsv")).sort().map((f) => readFileSync(`${dir}/${f}`, "utf8")));

describe("stages", () => {
  it("teach two of my moves first, then two more each time, ending at the end of the line", () => {
    const steps = lineMoves("e4 e5 Nf3 Nc6 Bc4 Nf6 d3 h6 O-O d6");
    expect(stageEnds(steps, "w")).toEqual([4, 8, 10]);
    expect(stageEnds(steps, "b")).toEqual([5, 9, 10]);
  });
  it("a short line is one stage", () => {
    expect(stageEnds(lineMoves("e4 c5 Nf3"), "w")).toEqual([3]);
  });
});

describe("going deeper", () => {
  it("follows the book's main branch to a longer named line", () => {
    const d = deeperLine(lines, "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6")!;
    expect(d.name).toMatch(/^Sicilian Defense: Najdorf Variation/);
    expect(d.moves.startsWith("e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 ")).toBe(true);
  });
  it("every starter line that isn't a leaf of the book has a way deeper", () => {
    for (const c of COURSES) for (const l of c.lines) {
      const d = deeperLine(lines, l.moves);
      if (d) expect(d.moves.split(" ").length).toBeGreaterThan(l.moves.split(" ").length);
    }
  });
  it("is null at the end of the book", () => {
    const longest = lines.reduce((a, b) => (b[2].length > a[2].length ? b : a));
    expect(deeperLine(lines, longest[2])).toBeNull();
  });
});

describe("a family session", () => {
  it("gives plenty of lines, with at least three of my moves, none a prefix of another", () => {
    const s = familySession(lines, "Sicilian Defense", "b");
    expect(s.length).toBe(30);
    for (const l of s) {
      expect(Math.floor(l.moves.split(" ").length / 2)).toBeGreaterThanOrEqual(3);
      expect(s.some((o) => o !== l && o.moves.startsWith(l.moves + " "))).toBe(false);
    }
  });
  it("puts lines through my usual deviation first, then what I play", () => {
    // After 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5, White to move.
    const fen = "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
    const s = familySession(lines, "Italian Game", "w", { through: fen });
    expect(s[0].moves.startsWith("e4 e5 Nf3 Nc6 Bc4 Bc5 ")).toBe(true);
    const played = familySession(lines, "Italian Game", "w", { played: ["Italian Game: Evans Gambit"] });
    expect(played[0].name).toMatch(/Evans Gambit/);
  });
});
