import { Chess } from "chess.js";
import type { Score } from "../engine/score";
import type { Goal } from "./endgame";

/**
 * When an endgame lesson is passed or failed. Stockfish has no tablebases here, so "won" and
 * "drawn" are judged from its own score, from my side:
 *
 * - A win is still on while the score is a mate for me or at least WON_CP. Below that, the win
 *   has slipped away. A draw by the rules (stalemate, repetition, 50 moves) also fails it.
 * - A draw is held while the score stays above -LOST_CP. I pass after holding it for the
 *   lesson's number of moves, or straight away if the game is drawn by the rules.
 * - Checkmate ends it: mine passes either goal, being mated fails it.
 */
export const WON_CP = 200;
export const LOST_CP = 300;

export type Verdict =
  | { state: "playing" }
  | { state: "passed"; why: string }
  | { state: "failed"; why: string };

/** Ended by the rules? Then who won, from my side. */
function ruleEnd(c: Chess, me: "w" | "b"): Exclude<Verdict, { state: "playing" }> | null {
  if (c.isCheckmate()) {
    return c.turn() === me ? { state: "failed", why: "Checkmated." } : { state: "passed", why: "Checkmate!" };
  }
  if (c.isStalemate()) return { state: "failed", why: "Stalemate: it's a draw." };
  if (c.isInsufficientMaterial()) return { state: "failed", why: "Not enough pieces left to mate: it's a draw." };
  if (c.isThreefoldRepetition()) return { state: "failed", why: "The same position three times: it's a draw." };
  if (c.isDraw()) return { state: "failed", why: "Fifty moves without a capture or pawn move: it's a draw." };
  return null;
}

const count = (c: Chess, color: "w" | "b", type: "p" | "q") =>
  c.board().flat().filter((p) => p && p.color === color && p.type === type).length;

export interface JudgeInput {
  goal: Goal;
  me: "w" | "b";
  /** The position now, with its history so repetitions count. */
  game: Chess;
  /** Stockfish's score of this position from my side, or null if not searched (game over). */
  score: Score | null;
  /** How many moves I have made. */
  myMoves: number;
  /** My queens at the start, to notice a promotion. */
  startQueens: number;
}

export function judge({ goal, me, game, score, myMoves, startQueens }: JudgeInput): Verdict {
  const end = ruleEnd(game, me);
  if (end) {
    if (goal.kind === "draw" && !game.isCheckmate()) return { state: "passed", why: `${end.why.replace(/:.*/, "")}: you held the draw.` };
    return end;
  }
  if (!score) return { state: "playing" };
  const winning = score.mate !== undefined ? score.mate > 0 : score.cp >= WON_CP;
  const lost = score.mate !== undefined ? score.mate < 0 : score.cp <= -LOST_CP;
  if (goal.kind === "win") {
    if (!winning) return { state: "failed", why: "The win has slipped away." };
    const them = me === "w" ? "b" : "w";
    if (goal.until === "promote" && count(game, me, "q") > startQueens) return { state: "passed", why: "The pawn has queened and the win is clear." };
    if (goal.until === "noPawns" && count(game, them, "p") === 0) return { state: "passed", why: "The pawn is gone and the win is clear." };
    return { state: "playing" };
  }
  if (lost) return { state: "failed", why: `${me === "w" ? "Black" : "White"} breaks through now: the draw is gone.` };
  if (myMoves >= goal.moves) return { state: "passed", why: `You held the draw for ${goal.moves} moves.` };
  return { state: "playing" };
}
