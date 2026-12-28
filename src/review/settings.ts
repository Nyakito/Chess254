/**
 * Every number used to label moves, in one place so it's easy to tune against chess.com.
 * Bump `version` whenever a number changes: saved reviews are then re-labelled from their
 * stored engine results, without running the engine again.
 * The loss table follows chess.com's public description of Classification V2. The other
 * numbers are starting values, not chess.com's own.
 */
export const REVIEW_SETTINGS: ReviewSettings = {
  version: 4,

  engine: {
    /**
     * Fixed node count per position, so results are repeatable. The engine keeps its hash from
     * one position to the next in a game, which at 100k nodes labels mistakes as well as 200k
     * nodes with a cleared hash, in half the time (checked on two games against 1M nodes).
     */
    nodes: 100_000,
    /** Book moves are labelled Book whatever the engine says: a short search is enough for the graph. */
    bookNodes: 15_000,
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

  brilliant: {
    maxLoss: 0.02,
    /** Net material offered (pawn 1, minor 3, rook 5, queen 9), lower below `ratingSplit`. */
    minOffer: { below: 2, from: 3 },
    ratingSplit: 1600,
    minAfter: 0.45,
    /** Not already completely winning: the second-best move must be below this. */
    secondBelow: 0.95,
  },

  great: {
    maxLoss: 0.02,
    /** Saves the game: `after` at least this while `second` is losing. */
    saveMinAfter: 0.4,
    /** Wins the game: `after` is winning while `second` is at most this. */
    winMaxSecond: 0.6,
  },

  tricky: {
    /** It would otherwise be Good or an Inaccuracy. */
    minLoss: 0.02,
    maxLoss: 0.1,
    /** The opponent's second-best reply is at least this much worse for them than their best. */
    replyGap: 0.15,
    /** A threat: if the opponent passed, the mover's chance would rise this much above `after`... */
    threatGain: 0.25,
    /** ...and this much above what they could already get before the move, so the threat is new. */
    newThreat: 0.1,
    /** Shallow search depth by the mover's rating: below 1200, up to 1800, above. */
    shallowDepth: { below1200: 1, upTo1800: 2, above: 4 },
  },

  /** Brilliant, Great and Tricky are searched again at this many times the nodes and kept only if they still hold. */
  recheckFactor: 5,

  /** When the PGN has no rating for the moving player. */
  defaultRating: 1200,

  /**
   * Per move: accuracy = a * exp(-k * lossPercent) - b, kept within 0..100.
   * Per game: the average of the plain mean and the harmonic mean of the moves (each move
   * counted as at least `harmonicFloor`), so one blunder pulls the game down as on chess.com.
   * k and the averaging were fitted on 60 real rapid games reviewed by chess.com (2026-12-28):
   * on the half not used for fitting, within 4.5 points of chess.com's accuracy on average,
   * down from 14 with the old plain mean and k = 0.04354.
   */
  accuracy: { a: 103.1668, k: 0.065, b: 3.1669, harmonicFloor: 10 },
};

export interface ReviewSettings {
  version: number;
  engine: { nodes: number; bookNodes: number; multipv: number };
  winK: number;
  bands: { winning: number; equalLow: number; equalHigh: number; losing: number };
  bestEpsilon: number;
  loss: { excellent: number; good: number; inaccuracy: number; mistake: number };
  miss: { afterAtMost: number };
  brilliant: { maxLoss: number; minOffer: { below: number; from: number }; ratingSplit: number; minAfter: number; secondBelow: number };
  great: { maxLoss: number; saveMinAfter: number; winMaxSecond: number };
  tricky: { minLoss: number; maxLoss: number; replyGap: number; threatGain: number; newThreat: number; shallowDepth: { below1200: number; upTo1800: number; above: number } };
  recheckFactor: number;
  defaultRating: number;
  accuracy: { a: number; k: number; b: number; harmonicFloor: number };
}
