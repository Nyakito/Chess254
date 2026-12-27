import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { getEngine } from "./engine";
import { toWhite, type Score } from "./score";

export interface LiveEval {
  score: Score; // White's point of view
  depth: number;
  best: string | null; // UCI
  final: boolean;
  /** Set when the game is over on the board. */
  result?: "1-0" | "0-1" | "1/2-1/2";
}

const cache = new Map<string, LiveEval>();
const NODES = 1_000_000;

/** Evaluation of one position from White's view, deepening live. Cancels when the position changes. */
export function useEval(fen: string | null): LiveEval | null {
  const [ev, setEv] = useState<LiveEval | null>(null);
  useEffect(() => {
    if (!fen) return setEv(null);
    const done = terminal(fen);
    if (done) return setEv(done);
    const hit = cache.get(fen);
    if (hit) return setEv(hit);
    setEv(null);
    const turn = fen.split(" ")[1] as "w" | "b";
    const ctrl = new AbortController();
    getEngine()
      .analyse(fen, {
        nodes: NODES,
        signal: ctrl.signal,
        onUpdate: (lines) => {
          const l = lines[0];
          if (l && l.depth >= 6) setEv({ score: toWhite(l.score, turn), depth: l.depth, best: l.pv[0], final: false });
        },
      })
      .then((r) => {
        if (r.cancelled || !r.lines[0]) return;
        const l = r.lines[0];
        const e: LiveEval = { score: toWhite(l.score, turn), depth: l.depth, best: r.bestmove, final: true };
        cache.set(fen, e);
        setEv(e);
      });
    return () => ctrl.abort();
  }, [fen]);
  return ev;
}

/** Finished positions are scored from the rules, not the engine. */
function terminal(fen: string): LiveEval | null {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { score: { mate: 0 }, depth: 0, best: null, final: true, result: c.turn() === "w" ? "0-1" : "1-0" };
  if (c.isDraw()) return { score: { cp: 0 }, depth: 0, best: null, final: true, result: "1/2-1/2" };
  return null;
}
