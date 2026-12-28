import { Chess } from "chess.js";
import type { Color } from "../db";
import { openingFamily, type OpeningLine } from "../review/openings";

export interface BookLine { moves: string; name: string }

/**
 * The book's main continuation of a line: at each move, follow the branch with the most named
 * lines under it (the book names more lines where more is played), and return the deepest named
 * line on that path. Null when no named line goes further.
 */
export function deeperLine(lines: OpeningLine[], moves: string): BookLine | null {
  let path = moves.trim();
  let cands = lines.filter(([, , m]) => m.startsWith(path + " "));
  let best: BookLine | null = null;
  while (cands.length) {
    const depth = path.split(" ").length;
    const counts = new Map<string, number>();
    for (const [, , m] of cands) {
      const t = m.split(" ")[depth];
      if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    if (!counts.size) break;
    const nextMove = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    path = `${path} ${nextMove}`;
    const named = cands.find(([, , m]) => m === path);
    if (named) best = { moves: named[2], name: named[1] };
    cands = cands.filter(([, , m]) => m.startsWith(path + " "));
  }
  return best;
}

const myMoveCount = (moves: string, side: Color) => {
  const n = moves.split(" ").length;
  return side === "w" ? Math.ceil(n / 2) : Math.floor(n / 2);
};

/** Placement and side to move only, so the same position matches however it was reached. */
const posKey = (fen: string) => fen.split(" ").slice(0, 2).join(" ");

export interface FamilyLine { n: number; moves: string; name: string }

/**
 * Lines to learn in one opening family as one side, best first:
 * lines through a position where I often leave book, then the variations I play, then the
 * book's main lines (those with the most named lines under them). A line I'd learn anyway as
 * part of a longer one is left out, and so are lines where I'd play fewer than three moves.
 */
export function familySession(lines: OpeningLine[], family: string, side: Color, opts: { played?: string[]; through?: string; max?: number } = {}): FamilyLine[] {
  const max = opts.max ?? 30;
  const fam = lines.map((l, n) => ({ n, eco: l[0], name: l[1], moves: l[2] })).filter((l) => openingFamily(l.name) === family);
  const under = (m: string) => fam.filter((o) => o.moves.startsWith(m + " ")).length;
  const through = opts.through ? posKey(opts.through) : null;
  const passes = (moves: string) => {
    if (!through) return false;
    const c = new Chess();
    for (const san of moves.split(" ")) {
      if (posKey(c.fen()) === through) return true;
      try { c.move(san); } catch { return false; }
    }
    return false;
  };
  const played = new Set(opts.played ?? []);
  const scored = fam
    .filter((l) => myMoveCount(l.moves, side) >= 3)
    .map((l) => ({ ...l, rank: (passes(l.moves) ? 2e6 : 0) + (played.has(l.name) ? 1e6 : 0) + under(l.moves) * 100 - l.moves.split(" ").length }))
    .sort((a, b) => b.rank - a.rank || a.n - b.n);
  const out: FamilyLine[] = [];
  for (const l of scored) {
    if (out.length >= max) break;
    // Already covered by a longer line in the session, or covers one: keep the longer only.
    if (out.some((o) => o.moves.startsWith(l.moves + " "))) continue;
    const i = out.findIndex((o) => l.moves.startsWith(o.moves + " "));
    if (i >= 0) { out[i] = { n: l.n, moves: l.moves, name: l.name }; continue; }
    out.push({ n: l.n, moves: l.moves, name: l.name });
  }
  return out;
}
