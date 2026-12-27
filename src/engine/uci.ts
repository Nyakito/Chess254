import type { Score } from "./score";

/** One line of a MultiPV search, scored from the side to move (as UCI reports it). */
export interface PvLine {
  multipv: number;
  depth: number;
  score: Score;
  nodes: number;
  pv: string[]; // UCI moves, e.g. "e2e4", "e7e8q"
}

/**
 * Parse a UCI `info` line that carries a score and a PV.
 * Returns null for other info lines (currmove, string, ...) and for bound-only scores,
 * which are provisional results from an aspiration window, not final ones.
 */
export function parseInfo(line: string): PvLine | null {
  if (!line.startsWith("info ")) return null;
  const t = line.split(/\s+/);
  let depth = 0, multipv = 1, nodes = 0;
  let score: Score | null = null;
  let pv: string[] = [];
  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case "depth": depth = Number(t[++i]); break;
      case "multipv": multipv = Number(t[++i]); break;
      case "nodes": nodes = Number(t[++i]); break;
      case "score": {
        const kind = t[++i], val = Number(t[++i]);
        score = kind === "mate" ? { mate: val } : { cp: val };
        if (t[i + 1] === "lowerbound" || t[i + 1] === "upperbound") return null;
        break;
      }
      case "pv": pv = t.slice(i + 1); i = t.length; break;
    }
  }
  if (!score || pv.length === 0) return null;
  return { multipv, depth, score, nodes, pv };
}

/** Parse `bestmove e2e4 ponder e7e5`. Returns null for `bestmove (none)` (no legal moves). */
export function parseBestMove(line: string): string | null | undefined {
  if (!line.startsWith("bestmove")) return undefined;
  const m = line.split(/\s+/)[1];
  return !m || m === "(none)" ? null : m;
}

/** Read `option name UCI_Elo type spin default 1320 min 1320 max 3190`. */
export function parseSpinOption(line: string): { name: string; min: number; max: number; def: number } | null {
  const m = /^option name (.+?) type spin default (-?\d+) min (-?\d+) max (-?\d+)/.exec(line);
  return m ? { name: m[1], def: Number(m[2]), min: Number(m[3]), max: Number(m[4]) } : null;
}
