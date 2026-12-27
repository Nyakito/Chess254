import { Chess, type Move } from "chess.js";
import { LABEL_META } from "../components/Badge";
import type { PlyInfo } from "../lib/pgn";
import type { Score } from "../engine/score";
import type { MoveResult, PositionAnalysis } from "./types";

const PIECE: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

export interface LineStep {
  san: string;
  from: string;
  to: string;
  color: "w" | "b";
  fenAfter: string;
  /** A short fact about the move, checked on the board: "takes the knight on f6", "checkmate". */
  idea: string | null;
}

/** Play a UCI line from a position and describe each move. Stops at the first illegal move. */
export function playLine(fen: string, uci: string[]): LineStep[] {
  const c = new Chess(fen);
  const out: LineStep[] = [];
  for (const u of uci) {
    let m: Move;
    try {
      m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    } catch {
      break;
    }
    out.push({ san: m.san, from: m.from, to: m.to, color: m.color, fenAfter: m.after, idea: moveIdea(m, c) });
  }
  return out;
}

/** What a move does, stated only when the board proves it. */
export function moveIdea(m: Move, after: Chess): string | null {
  const parts: string[] = [];
  if (m.captured) parts.push(`takes the ${PIECE[m.captured]} on ${m.to}`);
  if (m.promotion) parts.push(`promotes to a ${PIECE[m.promotion]}`);
  if (m.isKingsideCastle() || m.isQueensideCastle()) parts.push("castles to safety");
  if (after.isCheckmate()) parts.push("checkmate");
  else if (after.isStalemate()) parts.push("stalemate");
  else if (after.inCheck()) parts.push("check");
  return parts.length ? capitalise(parts.join(", ")) : null;
}

function capitalise(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}

function sanOf(fen: string, uci: string | null | undefined): string | null {
  if (!uci) return null;
  return playLine(fen, [uci])[0]?.san ?? null;
}

function mateText(s: Score | undefined): number | null {
  return s?.mate !== undefined && s.mate > 0 ? s.mate : null;
}

/**
 * One or two plain sentences for a move. Only facts checked on the board or in the engine's
 * line are stated; with nothing verifiable, it's just the label and the better move.
 */
export function explainMove(ply: PlyInfo, r: MoveResult, before: PositionAnalysis, after: PositionAnalysis): string {
  const name = LABEL_META[r.label].name.toLowerCase();
  const bestSan = sanOf(before.fen, r.best);
  switch (r.label) {
    case "book": return `${ply.san} is a book move.`;
    case "forced": return `${ply.san} was the only legal move.`;
    case "best": return `${ply.san} is the best move.`;
  }
  const article = /^[aeiou]/.test(name) ? "an" : "a";
  let text = `${ply.san} is ${r.label === "excellent" || r.label === "good" ? name : `${article} ${name}`}.`;

  if (["inaccuracy", "mistake", "blunder"].includes(r.label)) {
    // What the opponent's best reply does, from the engine's line in the position after the move.
    const reply = after.lines[0];
    const mateIn = mateText(reply?.score);
    const step = reply ? playLine(after.fen, reply.pv.slice(0, 1))[0] : undefined;
    if (mateIn) text += ` It allows checkmate in ${mateIn}.`;
    else if (step?.idea?.startsWith("Takes the") && !ply.flags.capture) {
      text += ` It lets ${step.san} take the ${step.idea.split(" ")[2]} on ${step.to}.`;
    }
  }
  if (r.label === "miss" && bestSan) {
    const best = playLine(before.fen, r.best ? [r.best] : [])[0];
    const mateIn = mateText(before.lines[0]?.score);
    if (mateIn) return `${text} ${bestSan} would have led to checkmate in ${mateIn}.`;
    if (best?.idea?.startsWith("Takes the")) return `${text} ${bestSan} would have taken the ${best.idea.split(" ")[2]}.`;
    return `${text} ${bestSan} would have kept a winning position.`;
  }
  if (bestSan) text += ` The best move was ${bestSan}.`;
  return text;
}

export interface Alternative {
  /** The full engine line for this move. */
  steps: LineStep[];
  /** Winning chance for the side to move if this line is played. */
  value: number;
}

/**
 * Other good moves besides the best one: the engine's other lines that are no more than
 * `maxLoss` worse than the best, leaving out the move actually played. At most two, so with
 * the best move there are never more than three arrows.
 */
export function alternatives(before: PositionAnalysis, maxLoss: number, win: (s: Score) => number, played?: string): Alternative[] {
  const [l1, ...rest] = before.lines;
  if (!l1) return [];
  const top = win(l1.score);
  return rest
    .filter((l) => top - win(l.score) <= maxLoss && l.pv[0] !== played)
    .slice(0, 2)
    .map((l) => ({ steps: playLine(before.fen, l.pv), value: win(l.score) }))
    .filter((a) => a.steps.length > 0);
}
