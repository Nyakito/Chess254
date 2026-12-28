import type { Score } from "../engine/score";

export const LABELS = [
  "brilliant", "great", "best", "excellent", "good", "book", "tricky",
  "inaccuracy", "mistake", "miss", "blunder", "forced",
] as const;
export type Label = (typeof LABELS)[number];

/** One engine line, scored from the side to move in its position. */
export interface StoredLine {
  score: Score;
  pv: string[];
  depth: number;
}

/** Raw engine output for one position. Kept so labels can be recomputed without the engine. */
export interface PositionAnalysis {
  fen: string;
  lines: StoredLine[]; // MultiPV order; empty for finished positions
  /** Extra searches for the move played from here, when it might be Brilliant, Great or Tricky. */
  check?: MoveCheck;
}

/**
 * Extra engine results for one move, made after the main pass and kept with the raw results so
 * labels can be recomputed without the engine (docs/SPEC.md, rule 6 and the re-check).
 */
export interface MoveCheck {
  /** This position again, at five times the nodes, MultiPV 2. */
  deep?: StoredLine[];
  /** The position after the move (the opponent to move), at five times the nodes, MultiPV 2. */
  replies?: StoredLine[];
  /** After the move, with the mover to move again: what they threaten. Absent if the move gives check. */
  threat?: StoredLine[];
  /** The same for the engine's best move instead, to compare the kind of threat. */
  bestThreat?: StoredLine[];
  /** The top three moves in a very shallow search, as a stand-in for what most players would see. */
  shallow?: { depth: number; moves: string[] };
}

export interface MoveResult {
  ply: number;
  label: Label;
  /** Winning chances (0..1) for the side that moved. */
  before: number;
  after: number;
  second: number | null;
  loss: number;
  accuracy: number;
  /** Engine's best move in UCI, if it differs from the move played. */
  best: string | null;
}

export interface StoredReview {
  gameId: string;
  engine: string;
  nodes: number;
  /** positions[i] is the position before ply i+1; the last entry is the final position. */
  positions: PositionAnalysis[];
  createdAt: number;
  /** How long the engine took on this device, to tune the node count for phones. */
  durationMs?: number;
  /** Everything below is derived from `positions` using the settings at `settingsVersion`. */
  settingsVersion: number;
  /** True once the extra searches for Brilliant, Great and Tricky have been made. */
  checked?: boolean;
  moves: MoveResult[];
  accuracy: { w: number | null; b: number | null };
}
