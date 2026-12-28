import { Chess } from "chess.js";
import { winChance } from "../engine/score";
import type { PlyInfo } from "../lib/pgn";
import { materialOffered } from "./material";
import { isPlainRetreat, threatKind } from "./tricky";
import { REVIEW_SETTINGS, type ReviewSettings } from "./settings";
import type { Label, MoveResult, PositionAnalysis } from "./types";

export interface ClassifyInput {
  plies: PlyInfo[];
  /** positions[i] is the position before ply i+1; positions[plies.length] is the final one. */
  positions: PositionAnalysis[];
  /** Number of opening plies that are book. */
  bookPlies: number;
  /** Each player's rating from the PGN, for the Brilliant threshold. */
  ratings?: { w?: number; b?: number };
}

/** Winning chance for the side to move in an analysed position, or from the rules if it's over. */
export function positionValue(p: PositionAnalysis): number {
  if (p.lines.length > 0) return winChance(p.lines[0].score);
  const c = new Chess(p.fen);
  if (c.isCheckmate()) return 0; // the side to move is mated
  return 0.5; // stalemate or another draw
}

/** Label every move. Pure: the same stored results and settings always give the same labels. */
export function classifyMoves(input: ClassifyInput, s: ReviewSettings = REVIEW_SETTINGS): MoveResult[] {
  const results: MoveResult[] = [];
  input.plies.forEach((ply, i) => {
    const pos = input.positions[i];
    const next = input.positions[i + 1];
    const [l1, l2] = pos.lines;
    const before = l1 ? winChance(l1.score) : positionValue(pos);
    const second = l2 ? winChance(l2.score) : null;
    const playedBest = l1?.pv[0] === ply.uci;
    // All values are from the mover's side. The next position is scored for the opponent.
    const after = playedBest ? before : l2?.pv[0] === ply.uci ? second! : 1 - positionValue(next);
    const loss = playedBest ? 0 : Math.max(0, before - after);
    const label = pickLabel({ i, ply, before, after, second, loss, playedBest, input, results, s });
    results.push({
      ply: ply.ply,
      label,
      before,
      after,
      second,
      loss,
      accuracy: moveAccuracy(loss, s),
      best: playedBest || !l1 ? null : l1.pv[0],
    });
  });
  return results;
}

interface Ctx {
  i: number;
  ply: PlyInfo;
  before: number;
  after: number;
  second: number | null;
  loss: number;
  playedBest: boolean;
  input: ClassifyInput;
  results: MoveResult[];
  s: ReviewSettings;
}

/** The first rule that matches wins (docs/SPEC.md, "How to label a move"). */
function pickLabel(c: Ctx): Label {
  const { s } = c;
  // 1. Forced
  if (new Chess(c.ply.fenBefore).moves().length === 1) return "forced";
  // 2. Book: this and every earlier move.
  if (c.i < c.input.bookPlies) return "book";
  // The special labels must also hold when the position is searched again, deeper.
  const deep = deeperCtx(c);
  // 3. Brilliant: a sound piece sacrifice.
  if (isBrilliant(c) && (!deep || isBrilliant(deep))) return "brilliant";
  // 4. Great: the move that decides the game, without a sacrifice.
  if (isGreat(c) && (!deep || isGreat(deep))) return "great";
  // 5. Miss: the opponent's last move handed me a win and I let it go.
  if (isMiss(c)) return "miss";
  // 6. Tricky: a slightly worse move that sets the opponent a hard problem.
  if (isTricky(c) && (!deep || isTricky(deep))) return "tricky";
  // 7. Best
  if (c.playedBest || c.loss <= s.bestEpsilon) return "best";
  // 8. Loss table
  if (c.loss <= s.loss.excellent) return "excellent";
  if (c.loss <= s.loss.good) return "good";
  if (c.loss <= s.loss.inaccuracy) return "inaccuracy";
  if (c.loss <= s.loss.mistake) return "mistake";
  return "blunder";
}

/** The same move judged on the deeper re-check, when there is one. */
function deeperCtx(c: Ctx): Ctx | null {
  const k = c.input.positions[c.i].check;
  const [d1, d2] = k?.deep ?? [];
  if (!d1) return null;
  const before = winChance(d1.score);
  const second = d2 ? winChance(d2.score) : null;
  const playedBest = d1.pv[0] === c.ply.uci;
  const after = playedBest ? before : d2?.pv[0] === c.ply.uci ? second! : k?.replies?.[0] ? 1 - winChance(k.replies[0].score) : c.after;
  return { ...c, before, second, after, playedBest, loss: playedBest ? 0 : Math.max(0, before - after) };
}

function isTricky(c: Ctx): boolean {
  const t = c.s.tricky;
  const k = c.input.positions[c.i].check;
  // Needs the extra searches; older reviews without them never show Tricky.
  if (!k?.replies?.length || !k.shallow) return false;
  if (c.loss <= t.minLoss || c.loss > t.maxLoss) return false;
  if (isSimpleRecapture(c) || isPlainRetreat(c.ply.fenBefore, c.ply.uci)) return false;
  // Most players at this rating wouldn't find it.
  if (k.shallow.moves.includes(c.ply.uci)) return false;
  // Hard to answer: only one good reply.
  const [r1, r2] = k.replies;
  if (r2 && winChance(r1.score) - winChance(r2.score) < t.replyGap) return false;
  // It sets a problem: a sacrifice, a check, or a new threat the engine's best move doesn't make.
  const rating = c.input.ratings?.[c.ply.color] ?? c.s.defaultRating;
  const b = c.s.brilliant;
  const sacrifice = materialOffered(c.ply.fenBefore, c.ply.uci) >= (rating < b.ratingSplit ? b.minOffer.below : b.minOffer.from);
  const check = new Chess(c.ply.fenAfter).inCheck();
  const threat = check ? null : threatKind(k.threat, c.before, c.after, t);
  if (threat && threatKind(k.bestThreat, c.before, c.before, t) === threat) return sacrifice;
  return sacrifice || check || threat !== null;
}

function isBrilliant(c: Ctx): boolean {
  const b = c.s.brilliant;
  if (c.loss > b.maxLoss || c.after < b.minAfter) return false;
  if (c.second === null || c.second >= b.secondBelow) return false;
  const rating = c.input.ratings?.[c.ply.color] ?? c.s.defaultRating;
  const need = rating < b.ratingSplit ? b.minOffer.below : b.minOffer.from;
  return materialOffered(c.ply.fenBefore, c.ply.uci) >= need;
}

function isGreat(c: Ctx): boolean {
  const g = c.s.great;
  if (c.loss > g.maxLoss || c.second === null || isSimpleRecapture(c)) return false;
  const { winning, losing } = c.s.bands;
  const saves = c.after >= g.saveMinAfter && c.second <= losing;
  const wins = c.after >= winning && c.second <= g.winMaxSecond;
  return saves || wins;
}

/** Taking back on the square where the opponent just captured. */
function isSimpleRecapture(c: Ctx): boolean {
  const prev = c.input.plies[c.i - 1];
  return !!prev && prev.flags.capture && c.ply.flags.capture && prev.to === c.ply.to;
}

function isMiss(c: Ctx): boolean {
  const prev = c.results[c.i - 1];
  if (!prev || !["mistake", "miss", "blunder"].includes(prev.label)) return false;
  const { winning } = c.s.bands;
  // `prev.before` is the opponent's chance before their move; mine is the complement.
  const wasWinningBefore = 1 - prev.before >= winning;
  return c.before >= winning && !wasWinningBefore && c.after <= c.s.miss.afterAtMost;
}

export function moveAccuracy(loss: number, s: ReviewSettings = REVIEW_SETTINGS): number {
  const { a, k, b } = s.accuracy;
  return Math.min(100, Math.max(0, a * Math.exp(-k * loss * 100) - b));
}

/**
 * Accuracy per player, leaving out book and forced moves: the average of the plain mean and the
 * harmonic mean of the move accuracies (see settings).
 */
export function gameAccuracy(plies: PlyInfo[], moves: MoveResult[], s: ReviewSettings = REVIEW_SETTINGS): { w: number | null; b: number | null } {
  const xs: Record<"w" | "b", number[]> = { w: [], b: [] };
  moves.forEach((m, i) => {
    if (m.label === "book" || m.label === "forced") return;
    xs[plies[i].color].push(m.accuracy);
  });
  const of = (v: number[]) => {
    if (!v.length) return null;
    const mean = v.reduce((a, x) => a + x, 0) / v.length;
    const harmonic = v.length / v.reduce((a, x) => a + 1 / Math.max(x, s.accuracy.harmonicFloor), 0);
    return (mean + harmonic) / 2;
  };
  return { w: of(xs.w), b: of(xs.b) };
}

/** Count each label per player, for the summary table. */
export function labelCounts(plies: PlyInfo[], moves: MoveResult[]): Record<"w" | "b", Partial<Record<Label, number>>> {
  const out: Record<"w" | "b", Partial<Record<Label, number>>> = { w: {}, b: {} };
  moves.forEach((m, i) => {
    const t = out[plies[i].color];
    t[m.label] = (t[m.label] ?? 0) + 1;
  });
  return out;
}
