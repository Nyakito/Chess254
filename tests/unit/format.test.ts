import { describe, expect, it } from "vitest";
import { formatTimeControl, outcome, timeAgo } from "../../src/lib/format";
import { speakable } from "../../src/lib/speech";

describe("formatting", () => {
  it("time controls", () => {
    expect(formatTimeControl("180")).toBe("3 min");
    expect(formatTimeControl("180+2")).toBe("3 | 2");
    expect(formatTimeControl("60")).toBe("1 min");
    expect(formatTimeControl("30")).toBe("30s");
    expect(formatTimeControl("1/86400")).toBe("1 day");
  });
  it("relative times", () => {
    expect(timeAgo(0, 10_000)).toBe("just now");
    expect(timeAgo(0, 120_000)).toBe("2 minutes ago");
    expect(timeAgo(0, 26 * 3600_000)).toBe("yesterday");
  });
  it("results", () => {
    expect(outcome("win")).toBe("win");
    expect(outcome("stalemate")).toBe("draw");
    expect(outcome("resigned")).toBe("loss");
  });
  it("reads notation the way a player says it", () => {
    expect(speakable("Nxf6+ is a mistake.")).toBe("knight takes f6 check is a mistake.");
    expect(speakable("Best was e8=Q#")).toBe("Best was pawn to e8 promotes to queen checkmate");
    expect(speakable("O-O-O")).toBe("castles queenside");
    expect(speakable("Rad1")).toBe("rook a to d1");
  });
});
