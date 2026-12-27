import { describe, expect, it } from "vitest";
import type { PuzzleAttempt } from "../../src/db";
import { dayKey, streakOf } from "../../src/progress/activity";
import { MIN_ATTEMPTS, rankThemes } from "../../src/progress/themes";

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();

describe("daily streak", () => {
  it("counts days in a row up to today", () => {
    const s = streakOf(["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28"], at(2026, 12, 28));
    expect(s).toMatchObject({ current: 4, best: 4, today: true });
  });

  it("is still alive while today is open, and broken by a missed day", () => {
    expect(streakOf(["2026-12-26", "2026-12-27"], at(2026, 12, 28))).toMatchObject({ current: 2, today: false });
    expect(streakOf(["2026-12-25", "2026-12-26"], at(2026, 12, 28)).current).toBe(0);
  });

  it("crosses months and years by the calendar, and keeps the best run", () => {
    const s = streakOf(["2026-11-01", "2026-11-02", "2026-11-03", "2026-12-31", "2027-01-01"], at(2027, 1, 1, 0));
    expect(s.current).toBe(2);
    expect(s.best).toBe(3);
    expect(s.week.map((d) => d.key)).toEqual(["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  });

  it("day keys are local dates", () => {
    expect(dayKey(at(2026, 3, 9, 0))).toBe("2026-03-09");
    expect(dayKey(at(2026, 3, 9, 23))).toBe("2026-03-09");
  });
});

describe("weakest themes", () => {
  let n = 0;
  const tries = (themes: string[], solved: boolean[], rating = 1500, mode: PuzzleAttempt["mode"] = "rated"): PuzzleAttempt[] =>
    solved.map((s) => ({ id: `p${n++}`, t: 1, solved: s, rating, mode, themes }));

  it("ranks by results against my level, and needs enough tries", () => {
    const history: [number, number][] = [[0, 1500]];
    const all = [
      ...tries(["fork"], [true, true, true, true, false]),
      ...tries(["pin"], [false, false, true, false, false]),
      ...tries(["skewer"], [false, false, false]), // too few
    ];
    const r = rankThemes(all, history);
    // fork: 4 of 5 at my level is better than expected, so it isn't weak.
    expect(r.map((t) => t.theme)).toEqual(["pin"]);
    expect(r[0]).toMatchObject({ attempts: 5, solved: 1 });
    expect(r.every((t) => t.attempts >= MIN_ATTEMPTS)).toBe(true);
  });

  it("missing hard puzzles counts less than missing easy ones", () => {
    const history: [number, number][] = [[0, 1500]];
    const r = rankThemes([...tries(["fork"], Array(5).fill(false), 2200), ...tries(["pin"], Array(5).fill(false), 900)], history);
    expect(r[0].theme).toBe("pin");
  });

  it("leaves out Rush and themes that can't be practised", () => {
    const r = rankThemes([...tries(["fork"], Array(6).fill(false), 1500, "rush"), ...tries(["short", "crushing", "middlegame"], Array(6).fill(false))], [[0, 1500]]);
    expect(r).toEqual([]);
  });
});
