import { describe, expect, it } from "vitest";
import { formatScore, toWhite, winChance } from "../../src/engine/score";

describe("scores", () => {
  it("converts side-to-move scores to White's view for both colours", () => {
    expect(toWhite({ cp: 50 }, "w")).toEqual({ cp: 50 });
    expect(toWhite({ cp: 50 }, "b")).toEqual({ cp: -50 });
    expect(toWhite({ mate: 2 }, "b")).toEqual({ mate: -2 });
  });
  it("maps centipawns to winning chances", () => {
    expect(winChance({ cp: 0 })).toBeCloseTo(0.5);
    expect(winChance({ cp: 300 })).toBeGreaterThan(0.7);
    expect(winChance({ cp: -300 })).toBeLessThan(0.3);
    expect(winChance({ mate: 3 })).toBe(1);
    expect(winChance({ mate: -1 })).toBe(0);
    expect(winChance({ mate: 0 })).toBe(0);
  });
  it("formats evaluations", () => {
    expect(formatScore({ cp: 34 })).toBe("+0.34");
    expect(formatScore({ cp: -120 })).toBe("-1.20");
    expect(formatScore({ cp: 0 })).toBe("0.00");
    expect(formatScore({ cp: 1534 })).toBe("+15.3");
    expect(formatScore({ mate: 3 })).toBe("M3");
    expect(formatScore({ mate: -2 })).toBe("-M2");
  });
});
