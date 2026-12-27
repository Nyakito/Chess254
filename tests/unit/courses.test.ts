import { readdirSync, readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { afterAll, describe, expect, it } from "vitest";
import { winChance } from "../../src/engine/score";
import { COURSES } from "../../src/openings/courses";
import { buildOpeningIndex, positionKey } from "../../src/review/openings";
import { REVIEW_SETTINGS } from "../../src/review/settings";
import { createNodeEngine } from "../support/nodeEngine";

const dir = "data/openings";
const index = buildOpeningIndex(readdirSync(dir).filter((f) => f.endsWith(".tsv")).map((f) => readFileSync(`${dir}/${f}`, "utf8")));

const play = (moves: string) => {
  const c = new Chess();
  return moves.split(" ").map((san) => {
    const before = c.fen();
    const m = c.move(san);
    return { before, m };
  });
};

describe("starter courses", () => {
  for (const course of COURSES) {
    for (const line of course.lines) {
      it(`${course.title}: ${line.name} stays in book and has that name`, () => {
        const steps = play(line.moves); // throws on an illegal move
        let name: string | null = null;
        for (const { m } of steps) {
          const v = index[positionKey(m.after)];
          expect(v, `${m.san} leaves book`).not.toBeUndefined();
          if (v) name = v[1];
        }
        expect(name).toBe(line.name);
        expect(course.match.test(line.name)).toBe(true);
        // The learner plays at least one move, and the line ends on one of their moves or the reply.
        expect(steps.some(({ m }) => m.color === course.side)).toBe(true);
      });
    }
  }
});

// Each learner move loses less than the inaccuracy cut-off, by the review's own measure.
describe("starter courses: Stockfish agrees with every learner move", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.terminate());
  for (const course of COURSES) {
    it(course.title, async () => {
      for (const line of course.lines) {
        for (const { before, m } of play(line.moves)) {
          if (m.color !== course.side) continue;
          const best = await engine.analyse(before, { nodes: 150_000, multipv: 1, fresh: true });
          const after = await engine.analyse(m.after, { nodes: 150_000, multipv: 1, fresh: true });
          const loss = winChance(best.lines[0].score) - (1 - winChance(after.lines[0].score));
          expect(loss, `${line.name}: ${m.san} loses ${loss.toFixed(3)}`).toBeLessThan(REVIEW_SETTINGS.loss.inaccuracy);
        }
      }
    }, 240_000);
  }
});
