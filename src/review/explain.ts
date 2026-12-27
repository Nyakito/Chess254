import { Chess, type Move } from "chess.js";
import { LABEL_META } from "../components/Badge";
import type { PlyInfo } from "../lib/pgn";
import type { Score } from "../engine/score";
import { detectMotif, type MotifInfo } from "../insights/motifs";
import { REVIEW_SETTINGS } from "./settings";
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


/**
 * One or two plain sentences for a move. Only facts checked on the board or in the engine's
 * line are stated: what the opponent's best reply does (checkmate, a fork, a pin, a free piece,
 * winning material), checked with the same detector as the mistake patterns, and the better move.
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
  const opponent = ply.color === "w" ? "Black" : "White";
  const bestLine = before.lines[0];
  const bestIdea = bestLine && r.best ? detectMotif(before.fen, bestLine.pv, bestLine.score) : null;

  if (r.label === "brilliant" || r.label === "great") {
    const idea = bestIdea ? whatItDoes(bestIdea) : null;
    return idea ? `${text} It ${idea}.` : text;
  }

  if (r.label === "miss") {
    if (!bestSan) return text;
    const idea = bestIdea ? whatItDoes(bestIdea) : null;
    return idea ? `${text} ${bestSan} ${idea}.` : `${text} ${bestSan} would have kept a winning position.`;
  }

  if (["inaccuracy", "mistake", "blunder"].includes(r.label)) {
    // Why it's bad: what the opponent's best reply does, from the engine's line after the move.
    const reply = after.lines[0];
    const threat = reply ? detectMotif(after.fen, reply.pv, reply.score) : null;
    const why = threat ? replyDoes(threat, opponent) : null;
    text += ` ${why ?? swingSentence(r, opponent, threat?.san)}`;
  }

  if (bestSan) {
    const idea = bestIdea && bestIdea.motif !== "other" ? whatItDoes(bestIdea) : null;
    text += idea ? ` Better was ${bestSan}, which ${idea}.` : ` Better was ${bestSan}.`;
  }
  return text;
}

const piece = (t: string) => PIECE[t] ?? "piece";

/** "Nxe5 wins the queen on e5 for free.", or null when the reply has no clear tactic. */
function replyDoes(m: MotifInfo, side: string): string | null {
  const [a, b] = m.targets ?? [];
  switch (m.motif) {
    case "mate": return `It lets ${side} checkmate in ${m.mateIn}, starting with ${m.san}.`;
    case "backRank": return `It allows a back-rank checkmate: ${side} mates in ${m.mateIn}, starting with ${m.san}.`;
    case "hanging": return a ? `It leaves the ${piece(a.type)} on ${a.square} hanging: ${m.san} wins it for free.` : null;
    case "fork": return a && b ? `It allows ${m.san}, a ${piece(m.piece!)} fork of the ${piece(a.type)} and the ${piece(b.type)}.` : null;
    case "pin": return a && b ? `It allows ${m.san}, pinning the ${piece(a.type)} on ${a.square} to the ${piece(b.type)}.` : null;
    case "skewer": return a && b ? `It allows ${m.san}, a skewer: the ${piece(a.type)} has to move and the ${piece(b.type)} behind it falls.` : null;
    case "discovered": return `It allows ${m.san}, a discovered attack that wins ${materialWord(m.swing ?? 0)}.`;
    case "material": return `After ${m.san}, ${side} wins ${materialWord(m.swing ?? 0)}.`;
    default: return null;
  }
}

/** For a good move: "wins the queen on h4 for free", "forks the king and the rook". */
function whatItDoes(m: MotifInfo): string | null {
  const [a, b] = m.targets ?? [];
  switch (m.motif) {
    case "mate":
    case "backRank": return `leads to checkmate in ${m.mateIn}`;
    case "hanging": return a ? `wins the ${piece(a.type)} on ${a.square} for free` : null;
    case "fork": return a && b ? `forks the ${piece(a.type)} and the ${piece(b.type)}` : null;
    case "pin": return a && b ? `pins the ${piece(a.type)} on ${a.square} to the ${piece(b.type)}` : null;
    case "skewer": return a && b ? `skewers the ${piece(a.type)} and the ${piece(b.type)}` : null;
    case "discovered": return `opens a discovered attack that wins ${materialWord(m.swing ?? 0)}`;
    case "material": return `wins ${materialWord(m.swing ?? 0)}`;
    default: return null;
  }
}

function materialWord(points: number): string {
  if (points >= 8) return "a queen's worth of material";
  if (points >= 5) return "a rook's worth of material";
  if (points >= 3) return "a piece";
  if (points === 2) return "the exchange";
  return "material";
}

/** No single tactic: say what the move did to the game, from the winning chances. */
function swingSentence(r: MoveResult, opponent: string, replySan?: string): string {
  const { winning, losing, equalLow } = REVIEW_SETTINGS.bands;
  const reply = replySan ? ` The strongest reply is ${replySan}.` : "";
  if (r.before >= winning && r.after <= losing) return `It turns a winning position into a losing one.${reply}`;
  if (r.before >= winning && r.after < winning) return `It throws away a winning position.${reply}`;
  if (r.before >= equalLow && r.after <= losing) return `It hands ${opponent} a clear advantage.${reply}`;
  if (r.after <= losing) return `It makes a difficult position worse.${reply}`;
  return `It gives ${opponent} an easier game.${reply}`;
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
