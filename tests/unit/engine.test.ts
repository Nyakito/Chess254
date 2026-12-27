import { afterAll, describe, expect, it } from "vitest";
import { Engine, type Transport } from "../../src/engine/engine";
import { buildLevels } from "../../src/engine/levels";
import { createNodeEngine } from "../support/nodeEngine";

/** A scripted engine: replies to each command from a table. */
function fakeTransport(reply: (cmd: string) => string[]): Transport & { sent: string[]; emit(l: string): void } {
  let cb: (l: string) => void = () => {};
  const sent: string[] = [];
  return {
    sent,
    emit: (l) => cb(l),
    send(cmd) {
      sent.push(cmd);
      queueMicrotask(() => reply(cmd).forEach((l) => cb(l)));
    },
    onLine: (f) => (cb = f),
    terminate() {},
  };
}

describe("Engine (scripted)", () => {
  it("weakens only the searches that ask, and resets to full strength afterwards", async () => {
    const t = fakeTransport((cmd) => (cmd.startsWith("go") ? ["info depth 1 score cp 5 nodes 1 pv e2e4", "bestmove e2e4"] : handshake(cmd)));
    const e = new Engine(t);
    await e.analyse("a", { nodes: 10 });
    await e.analyse("b", { nodes: 10, strength: { skill: 3 } });
    await e.analyse("c", { nodes: 10, strength: { skill: 3 } });
    await e.analyse("d", { movetime: 10, strength: { elo: 1700 } });
    await e.analyse("e", { nodes: 10 });
    expect(t.sent.filter((c) => c.startsWith("setoption"))).toEqual([
      "setoption name Skill Level value 3",
      "setoption name Skill Level value 20",
      "setoption name UCI_LimitStrength value true",
      "setoption name UCI_Elo value 1700",
      "setoption name UCI_LimitStrength value false",
    ]);
  });

  it("builds play levels from the engine's reported ranges", () => {
    const spin = new Map([["Skill Level", { min: 0, max: 20, def: 20 }], ["UCI_Elo", { min: 1500, max: 2100, def: 1500 }]]);
    const ids = buildLevels(spin).map((l) => l.id);
    expect(ids).toEqual(["skill0", "skill3", "skill6", "elo1700", "elo2000", "full"]);
    expect(buildLevels(new Map()).map((l) => l.id)).toEqual(["full"]);
  });

  const handshake = (cmd: string) =>
    cmd === "uci" ? ["id name Fakefish", "option name UCI_Elo type spin default 1320 min 1320 max 3190", "uciok"]
      : cmd === "isready" ? ["readyok"] : [];

  it("runs searches one at a time and returns MultiPV lines in order", async () => {
    const t = fakeTransport((cmd) =>
      cmd.startsWith("go")
        ? ["info depth 3 multipv 2 score cp 10 nodes 9 pv d2d4", "info depth 3 multipv 1 score cp 30 nodes 9 pv e2e4", "bestmove e2e4"]
        : handshake(cmd),
    );
    const e = new Engine(t);
    const [a, b] = await Promise.all([e.analyse("fen1", { multipv: 2, nodes: 100 }), e.analyse("fen2", { multipv: 2, nodes: 100 })]);
    expect(e.name).toBe("Fakefish");
    expect(e.spinOptions.get("UCI_Elo")).toMatchObject({ min: 1320, max: 3190 });
    expect(a.lines.map((l) => l.pv[0])).toEqual(["e2e4", "d2d4"]);
    expect(b.bestmove).toBe("e2e4");
    expect(t.sent.filter((c) => c.startsWith("setoption"))).toEqual(["setoption name MultiPV value 2"]);
    expect(t.sent.filter((c) => c.startsWith("go"))).toEqual(["go nodes 100", "go nodes 100"]);
  });

  it("cancels: a queued search never starts, a running one stops and still waits for bestmove", async () => {
    const t = fakeTransport((cmd) => (cmd === "stop" ? ["bestmove a2a3"] : handshake(cmd)));
    const e = new Engine(t);
    const ctrl1 = new AbortController(), ctrl2 = new AbortController();
    const p1 = e.analyse("fen1", { signal: ctrl1.signal });
    const p2 = e.analyse("fen2", { signal: ctrl2.signal });
    const p3 = e.analyse("fen3", { depth: 1 });
    await e.ready;
    ctrl2.abort();
    ctrl1.abort();
    expect((await p2).cancelled).toBe(true);
    expect((await p1).cancelled).toBe(true);
    // fen3 runs only after fen1's bestmove arrived; fen2 never reached the engine.
    await Promise.resolve();
    expect(t.sent.filter((c) => c.startsWith("position"))).toEqual(["position fen fen1", "position fen fen3"]);
    t.emit("bestmove e2e4");
    expect((await p3).bestmove).toBe("e2e4");
  });
});

describe("Engine (real Stockfish lite)", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.terminate());

  it("reports its name and the UCI_Elo range", async () => {
    await engine.ready;
    expect(engine.name).toMatch(/Stockfish/);
    const elo = engine.spinOptions.get("UCI_Elo");
    expect(elo && elo.max > elo.min).toBe(true);
  });

  it("finds mate in one, scored for the side to move", async () => {
    // Black to move, Qh4# is mate (fool's mate).
    const r = await engine.analyse("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2", { nodes: 50_000, multipv: 2 });
    expect(r.bestmove).toBe("d8h4");
    expect(r.lines[0].score).toEqual({ mate: 1 });
    expect(r.lines).toHaveLength(2);
  });

  it("gives the same result for the same node count", async () => {
    const fen = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";
    const a = await engine.analyse(fen, { nodes: 100_000, multipv: 2, fresh: true });
    await engine.analyse("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1", { nodes: 50_000 });
    const b = await engine.analyse(fen, { nodes: 100_000, multipv: 2, fresh: true });
    expect(b.lines.map((l) => [l.pv[0], l.score])).toEqual(a.lines.map((l) => [l.pv[0], l.score]));
  });
}, 60_000);

describe("recorded Brilliant and Great positions still hold for real Stockfish", () => {
  const engine = createNodeEngine();
  afterAll(() => engine.terminate());
  const at = (fen: string) => engine.analyse(fen, { nodes: 200_000, multipv: 2, fresh: true });
  it("Rxh6+ is mate in 2 and the next best is about equal", async () => {
    const r = await at("1q4rk/6p1/4N2p/8/8/7R/5PP1/6KR w - - 0 1");
    expect(r.lines[0].pv[0]).toBe("h3h6");
    expect(r.lines[0].score.mate).toBe(2);
    expect(Math.abs(r.lines[1].score.cp ?? 999)).toBeLessThan(150);
  }, 60_000);
  it("Ne6 is the only move that stops mate", async () => {
    const r = await at("6k1/2r2p1p/5PpQ/2n5/8/7P/5PP1/6K1 b - - 0 1");
    expect(r.lines[0].pv[0]).toBe("c5e6");
    expect(r.lines[0].score.cp).toBeGreaterThan(-150);
    expect(r.lines[1].score.mate).toBeLessThan(0);
  }, 60_000);
});
