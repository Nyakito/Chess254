import { Chess } from "chess.js";
import type { GameRecord } from "../db";
import { winChance } from "../engine/score";
import type { ParsedGame } from "../lib/pgn";
import type { Label, StoredReview } from "../review/types";
import { detectMotif, motifKey, motifName, type MotifInfo } from "./motifs";

export interface ReviewedGame {
  game: GameRecord;
  parsed: ParsedGame;
  review: StoredReview;
}

/** One of my mistakes, misses or blunders, with the idea behind it. */
export interface Slip {
  id: string; // gameId:ply
  gameId: string;
  ply: number;
  label: Label;
  endTime: number;
  /** "allowed": my move let the opponent do this. "missed": I could have done this. */
  kind: "allowed" | "missed";
  motif: MotifInfo;
  /** The puzzle: the position to solve, and the engine's line from it. */
  fen: string;
  line: string[];
  /** Other moves that also solve it (a second engine line nearly as good, or any checkmate). */
  alsoGood: string[];
  /** False when several moves are about equally good, so it wouldn't make a fair puzzle. */
  puzzle: boolean;
  san: string; // the move I played
}

const SLIP_LABELS: Label[] = ["mistake", "miss", "blunder"];

/** Every slip of mine in these games, newest game first. */
export function collectSlips(games: ReviewedGame[]): Slip[] {
  const out: Slip[] = [];
  for (const { game, parsed, review } of [...games].sort((a, b) => b.game.endTime - a.game.endTime)) {
    review.moves.forEach((m, i) => {
      const ply = parsed.plies[i];
      if (!ply || ply.color !== game.userColor || !SLIP_LABELS.includes(m.label)) return;
      // A miss: what I could have played. A mistake or blunder: what my move allowed.
      const kind = m.label === "miss" ? "missed" : "allowed";
      const pos = kind === "missed" ? review.positions[i] : review.positions[i + 1];
      const [l1, l2] = pos?.lines ?? [];
      if (!l1?.pv.length) return;
      const motif = detectMotif(pos.fen, l1.pv, l1.score);
      const best = winChance(l1.score);
      const second = l2 ? winChance(l2.score) : null;
      const alsoGood = l2 && second !== null && best - second <= 0.02 ? [l2.pv[0]] : [];
      // Only a fair puzzle if one move clearly stands out, or it mates.
      const clear = second === null || best - second >= 0.1 || (l1.score.mate ?? 0) > 0;
      out.push({
        id: `${game.id}:${ply.ply}`,
        gameId: game.id,
        ply: ply.ply,
        label: m.label,
        endTime: game.endTime,
        kind,
        motif,
        fen: pos.fen,
        line: l1.pv,
        alsoGood,
        puzzle: clear && best >= 0.6,
        san: ply.san,
      });
    });
  }
  return out;
}

export interface Pattern {
  key: string;
  kind: Slip["kind"];
  motif: MotifInfo;
  slips: Slip[];
}

export interface PatternReport {
  /** Slips looked at for the headline: the most recent ones. */
  recent: number;
  /** Most common patterns, biggest first. Positional slips are left out: there's no single drill for them. */
  patterns: Pattern[];
  headline: string | null;
}

/** Group the most recent slips by what went wrong. */
export function findPatterns(slips: Slip[], recentCount = 20): PatternReport {
  const recent = slips.slice(0, recentCount);
  const groups = new Map<string, Pattern>();
  for (const s of recent) {
    if (s.motif.motif === "other") continue;
    const key = `${s.kind}:${motifKey(s.motif)}`;
    const g = groups.get(key) ?? { key, kind: s.kind, motif: s.motif, slips: [] };
    g.slips.push(s);
    groups.set(key, g);
  }
  const patterns = [...groups.values()].sort((a, b) => b.slips.length - a.slips.length);
  const top = patterns[0];
  return { recent: recent.length, patterns, headline: top && top.slips.length >= 2 ? headline(top, recent.length) : null };
}

/** "6 of your last 10 mistakes let your opponent play a knight fork." */
export function headline(p: Pattern, of: number): string {
  const n = p.slips.length;
  const name = motifName(p.motif);
  const article = /^[aeiou]/.test(name) ? "an" : "a";
  return p.kind === "allowed"
    ? `${n} of your last ${of} mistakes let your opponent play ${article} ${name}.`
    : `${n} of your last ${of} mistakes were a missed ${name}.`;
}

/** True if `uci` solves the puzzle: the engine's move, an equally good one, or any checkmate. */
export function solves(s: Slip, uci: string): boolean {
  if (uci === s.line[0] || s.alsoGood.includes(uci)) return true;
  const c = new Chess(s.fen);
  try {
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return false;
  }
  return c.isCheckmate();
}
