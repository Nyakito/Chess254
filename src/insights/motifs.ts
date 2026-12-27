import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import type { Score } from "../engine/score";
import { captureGain, VALUE } from "../review/material";

/** The tactical idea behind an engine line, found by checking the board, never guessed. */
export type Motif = "mate" | "backRank" | "fork" | "pin" | "skewer" | "discovered" | "hanging" | "material" | "other";

export interface MotifInfo {
  motif: Motif;
  /** The piece that carries it out: the forking knight, the pinning bishop. */
  piece?: PieceSymbol;
  /** The first move of the line, in SAN. */
  san?: string;
  /** What it hits: both pieces of a fork; front then back for a pin or skewer; the piece taken when hanging. */
  targets?: { type: PieceSymbol; square: string }[];
  /** Material won along the line (pawn 1, minor 3, rook 5, queen 9). */
  swing?: number;
  mateIn?: number;
}

const FILES = "abcdefgh";
const RAYS: Record<"b" | "r", [number, number][]> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
};

/**
 * What the side to move achieves with `pv` from `fen`. `score` is the line's engine score for
 * that side. Checks in order: checkmate, a free piece, fork, pin or skewer, discovered attack,
 * then any line that simply wins material.
 */
export function detectMotif(fen: string, pv: string[], score?: Score): MotifInfo {
  const c = new Chess(fen);
  const me = c.turn();
  const first = pv[0];
  if (!first) return { motif: "other" };

  const san = (() => { try { return new Chess(fen).move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] }).san; } catch { return undefined; } })();
  if (score?.mate !== undefined && score.mate > 0) return { motif: isBackRankMate(fen, pv) ? "backRank" : "mate", san, mateIn: score.mate };

  const gainNow = captureGainOfMove(c, first);
  let m: Move;
  try {
    m = c.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] });
  } catch {
    return { motif: "other" };
  }
  const swing = materialSwing(fen, pv.slice(0, 8), me);
  // A capture that wins at least a minor piece outright: it was left hanging.
  const taken = m.captured ? [{ type: m.captured, square: m.to }] : undefined;
  if (m.captured && m.captured !== "p" && gainNow >= 3) return { motif: "hanging", piece: m.captured, san, targets: taken, swing };
  if (swing >= 2) {
    const fork = forkTargets(c, m, me);
    if (fork) return { motif: "fork", piece: m.piece, san, targets: fork, swing };
    const ray = pinOrSkewer(c, m, me);
    if (ray) return { motif: ray.kind, piece: m.piece, san, targets: ray.targets, swing };
    if (isDiscovered(fen, c, m, me)) return { motif: "discovered", piece: m.piece, san, swing };
    if (m.captured && gainNow >= 2) return { motif: "hanging", piece: m.captured, san, targets: taken, swing };
    return { motif: "material", san, swing };
  }
  return { motif: "other", san };
}

/** Pieces won minus pieces lost by `me` along the line (pawn 1, minor 3, rook 5, queen 9). */
export function materialSwing(fen: string, pv: string[], me: Color): number {
  const c = new Chess(fen);
  let net = 0;
  for (const u of pv) {
    let m: Move;
    try {
      m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    } catch {
      break;
    }
    const v = (m.captured ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion] - 1 : 0);
    net += m.color === me ? v : -v;
  }
  return net;
}

function captureGainOfMove(c: Chess, uci: string): number {
  const to = uci.slice(2, 4) as Square;
  const target = c.get(to);
  if (!target) return 0;
  // Gain for this particular capture: what we take, less what the opponent wins back on the square.
  try {
    c.move({ from: uci.slice(0, 2), to, promotion: uci[4] });
  } catch {
    return 0;
  }
  const back = captureGain(c, to);
  c.undo();
  return VALUE[target.type] - back;
}

/** The moved piece attacks two or more targets worth taking: the king, or pieces worth more or undefended. */
function forkTargets(after: Chess, m: Move, me: Color): { type: PieceSymbol; square: string }[] | null {
  const them: Color = me === "w" ? "b" : "w";
  const targets: { type: PieceSymbol; square: string }[] = [];
  for (const { square, type } of pieces(after, them)) {
    if (type === "p") continue;
    if (!after.attackers(square, me).includes(m.to as Square)) continue;
    const worthIt = type === "k" || VALUE[type] > VALUE[m.piece] || !after.isAttacked(square, them);
    if (worthIt) targets.push({ type, square });
  }
  // The king first, then the most valuable.
  targets.sort((a, b) => (b.type === "k" ? 100 : VALUE[b.type]) - (a.type === "k" ? 100 : VALUE[a.type]));
  return targets.length >= 2 ? targets.slice(0, 2) : null;
}

/** A bishop, rook or queen lines up two enemy pieces: a pin if the one behind is worth more, else a skewer. */
function pinOrSkewer(after: Chess, m: Move, me: Color): { kind: "pin" | "skewer"; targets: { type: PieceSymbol; square: string }[] } | null {
  if (!["b", "r", "q"].includes(m.piece)) return null;
  const rays = m.piece === "q" ? [...RAYS.b, ...RAYS.r] : RAYS[m.piece as "b" | "r"];
  const f0 = FILES.indexOf(m.to[0]), r0 = Number(m.to[1]);
  for (const [df, dr] of rays) {
    const hits: { type: PieceSymbol; color: Color; square: string }[] = [];
    for (let f = f0 + df, r = r0 + dr; f >= 0 && f < 8 && r >= 1 && r <= 8 && hits.length < 2; f += df, r += dr) {
      const sq = `${FILES[f]}${r}`;
      const p = after.get(sq as Square);
      if (p) hits.push({ ...p, square: sq });
    }
    if (hits.length < 2 || hits.some((h) => h.color === me)) continue;
    const [front, back] = hits;
    const v = (t: PieceSymbol) => (t === "k" ? 100 : VALUE[t]);
    const targets = [{ type: front.type, square: front.square }, { type: back.type, square: back.square }];
    if (back.type !== "p" && v(back.type) > v(front.type)) return { kind: "pin", targets };
    if (front.type !== "p" && v(front.type) > v(back.type) && back.type !== "p") return { kind: "skewer", targets };
  }
  return null;
}

/** Moving a piece opens a line for another one, which now attacks something it didn't before. */
function isDiscovered(fenBefore: string, after: Chess, m: Move, me: Color): boolean {
  const before = new Chess(fenBefore);
  const them: Color = me === "w" ? "b" : "w";
  for (const { square, type } of pieces(after, them)) {
    if (type === "p") continue;
    const now = after.attackers(square, me).filter((s) => s !== m.to);
    const was = new Set(before.attackers(square, me));
    if (now.some((s) => !was.has(s))) return true;
  }
  return false;
}

/** Checkmate delivered by a rook or queen along the mated king's back rank. */
function isBackRankMate(fen: string, pv: string[]): boolean {
  const c = new Chess(fen);
  let last: Move | null = null;
  for (const u of pv) {
    try {
      last = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    } catch {
      return false;
    }
    if (c.isCheckmate()) break;
  }
  if (!last || !c.isCheckmate() || !["r", "q"].includes(last.piece)) return false;
  const king = pieces(c, c.turn()).find((p) => p.type === "k")!;
  const backRank = c.turn() === "w" ? "1" : "8";
  return king.square[1] === backRank && last.to[1] === backRank;
}

function pieces(c: Chess, color: Color) {
  return c.board().flat().filter((p): p is NonNullable<typeof p> => !!p && p.color === color);
}

const PIECE_NAME: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

/** "knight fork", "pin", "free piece": the short name used in headlines. */
export function motifName(m: MotifInfo, plural = false): string {
  const s = plural ? "s" : "";
  switch (m.motif) {
    case "mate": return `checkmate${plural ? "s" : ""}`;
    case "backRank": return `back-rank mate${s}`;
    case "fork": return `${m.piece ? PIECE_NAME[m.piece] + " " : ""}fork${s}`;
    case "pin": return `pin${s}`;
    case "skewer": return `skewer${s}`;
    case "discovered": return `discovered attack${s}`;
    case "hanging": return plural ? "free pieces" : "free piece";
    case "material": return plural ? "tactics that won material" : "tactic that won material";
    default: return plural ? "positional slips" : "positional slip";
  }
}

/** Key for grouping: knight forks and queen forks are different habits. */
export function motifKey(m: MotifInfo): string {
  return m.motif === "fork" ? `fork:${m.piece}` : m.motif;
}

/** "let your opponent play a knight fork", "left a piece hanging": what my move allowed. */
export function allowedPhrase(m: MotifInfo): string {
  switch (m.motif) {
    case "mate": return "allowed checkmate";
    case "backRank": return "allowed a back-rank mate";
    case "fork": return `let your opponent play a ${motifName(m)}`;
    case "pin": return "walked into a pin";
    case "skewer": return "walked into a skewer";
    case "discovered": return "allowed a discovered attack";
    case "hanging": return "left a piece hanging";
    case "material": return "let your opponent win material";
    default: return "lost ground";
  }
}

/** "missed a knight fork", "missed checkmate". */
export function missedPhrase(m: MotifInfo): string {
  if (m.motif === "mate") return "missed checkmate";
  if (m.motif === "hanging") return "missed a free piece";
  if (m.motif === "material") return "missed a way to win material";
  if (m.motif === "other") return "missed a winning move";
  const n = motifName(m);
  return `missed ${/^[aeiou]/.test(n) ? "an" : "a"} ${n}`;
}
