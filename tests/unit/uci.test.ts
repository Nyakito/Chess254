import { describe, expect, it } from "vitest";
import { parseBestMove, parseInfo, parseSpinOption } from "../../src/engine/uci";

describe("UCI parsing", () => {
  it("reads a MultiPV info line", () => {
    const l = parseInfo("info depth 14 seldepth 20 multipv 2 score cp -31 nodes 201345 nps 900000 time 220 pv e7e5 g1f3 b8c6");
    expect(l).toEqual({ multipv: 2, depth: 14, score: { cp: -31 }, nodes: 201345, pv: ["e7e5", "g1f3", "b8c6"] });
  });
  it("reads mate scores", () => {
    expect(parseInfo("info depth 5 score mate -2 nodes 10 pv h7h8")?.score).toEqual({ mate: -2 });
  });
  it("ignores bound scores and lines without a PV", () => {
    expect(parseInfo("info depth 10 score cp 20 lowerbound nodes 5 pv e2e4")).toBeNull();
    expect(parseInfo("info depth 10 currmove e2e4 currmovenumber 1")).toBeNull();
    expect(parseInfo("info string NNUE evaluation enabled")).toBeNull();
  });
  it("reads bestmove", () => {
    expect(parseBestMove("bestmove e7e8q ponder a2a3")).toBe("e7e8q");
    expect(parseBestMove("bestmove (none)")).toBeNull();
    expect(parseBestMove("info depth 1")).toBeUndefined();
  });
  it("reads the UCI_Elo range from the engine instead of assuming it", () => {
    expect(parseSpinOption("option name UCI_Elo type spin default 1320 min 1320 max 3190")).toEqual({ name: "UCI_Elo", def: 1320, min: 1320, max: 3190 });
  });
});
