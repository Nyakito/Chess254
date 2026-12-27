/**
 * Every number used to label moves, in one place so it's easy to tune against chess.com.
 * Bump `version` whenever a number changes: saved reviews are then re-labelled from their
 * stored engine results, without running the engine again.
 * The loss table follows chess.com's public description of Classification V2. The other
 * numbers are starting values, not chess.com's own.
 */
export const REVIEW_SETTINGS: ReviewSettings = {
  version: 1,

  engine: {
    /** Fixed node count per position, so results are repeatable. Tune for the phone. */
    nodes: 200_000,
    multipv: 2,
  },

  /** win(cp) = 1 / (1 + exp(-k * cp)) */
  winK: 0.00368208,

  bands: {
    winning: 0.7, // at or above
    equalLow: 0.4,
    equalHigh: 0.6,
    losing: 0.3, // at or below
  },

  /** A move this close to the engine's first choice counts as equal to it ("Best"). */
  bestEpsilon: 0.0005,

  /** Upper bound of `loss` for each label; above `mistake` is a blunder. */
  loss: {
    excellent: 0.02,
    good: 0.05,
    inaccuracy: 0.1,
    mistake: 0.2,
  },

  miss: {
    /** The move counts as not taking the chance when `after` is at or below this. */
    afterAtMost: 0.6,
  },

  /** When the PGN has no rating for the moving player. */
  defaultRating: 1200,

  /** accuracy = a * exp(-k * lossPercent) - b, kept within 0..100 */
  accuracy: { a: 103.1668, k: 0.04354, b: 3.1669 },
};

export interface ReviewSettings {
  version: number;
  engine: { nodes: number; multipv: number };
  winK: number;
  bands: { winning: number; equalLow: number; equalHigh: number; losing: number };
  bestEpsilon: number;
  loss: { excellent: number; good: number; inaccuracy: number; mistake: number };
  miss: { afterAtMost: number };
  defaultRating: number;
  accuracy: { a: number; k: number; b: number };
}
