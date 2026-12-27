import { REVIEW_SETTINGS } from "../review/settings";
const WIN_K = REVIEW_SETTINGS.winK;

/** An engine score: centipawns, or moves to mate (positive = the side it's measured for mates). */
export type Score = { cp: number; mate?: undefined } | { mate: number; cp?: undefined };

/** Flip a score to the other side's point of view. */
export function negate(s: Score): Score {
  return s.mate !== undefined ? { mate: -s.mate } : { cp: -s.cp };
}

/**
 * UCI reports scores from the side to move. Convert to White's point of view.
 * `turn` is the side to move in the analysed position.
 */
export function toWhite(s: Score, turn: "w" | "b"): Score {
  return turn === "w" ? s : negate(s);
}

/** Winning chance from 0 to 1 for the side the score belongs to (see docs/SPEC.md). */
export function winChance(s: Score): number {
  // "mate 0" means the side to move is already checkmated.
  if (s.mate !== undefined) return s.mate > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-WIN_K * s.cp));
}

/** Short text for an evaluation from White's view: "+0.34", "-1.20", "M3", "-M2". */
export function formatScore(s: Score): string {
  if (s.mate !== undefined) {
    if (s.mate === 0) return "#";
    return s.mate > 0 ? `M${s.mate}` : `-M${-s.mate}`;
  }
  if (s.cp === 0) return "0.00";
  const p = Math.abs(s.cp) / 100;
  return (s.cp > 0 ? "+" : "-") + p.toFixed(p < 10 ? 2 : 1);
}
