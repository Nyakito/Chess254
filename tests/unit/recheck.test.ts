import { afterAll, describe, expect, it } from "vitest";
import { OPERA_GAME } from "../../src/lib/samples";
import { parseGame } from "../../src/lib/pgn";
import { analysePositions, buildReview } from "../../src/review/analyse";
import { createNodeEngine } from "../support/nodeEngine";

describe("the extra searches with real Stockfish (Morphy's Opera Game)", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.terminate());
  it("are made only for a few moves, and the famous sacrifices stay Brilliant", async () => {
    const g = parseGame(OPERA_GAME);
    const ps = (await analysePositions(engine, g, { bookPlies: 6 }))!;
    const checked = ps.filter((p) => p.check);
    expect(checked.length).toBeGreaterThan(0);
    expect(checked.length).toBeLessThanOrEqual(ps.length / 3);
    for (const p of checked) expect(p.check!.deep ?? p.check!.shallow).toBeTruthy();
    const r = buildReview("opera", g, ps, { engine: "sf", nodes: 100_000, createdAt: 0 }, null);
    expect(r.checked).toBe(true);
    const label = (san: string) => r.moves[g.plies.findIndex((p) => p.san === san)].label;
    expect(label("Rxd7")).toBe("brilliant");
    expect(label("Qb8+")).toBe("brilliant");
  }, 240_000);
});
