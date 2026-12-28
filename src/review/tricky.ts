import { Chess, type Square } from "chess.js";
import { winChance } from "../engine/score";
import { captureGain } from "./material";
import type { ReviewSettings } from "./settings";
import type { StoredLine } from "./types";

/**
 * The same position with the other side to move, as if the side to move passed: used to see
 * what a move threatens. Null when that's impossible because the side that would pass gives
 * check (the other king would be capturable).
 */
export function nullMoveFen(fen: string): string | null {
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  const out = parts.join(" ");
  try {
    // chess.js refuses a position where the side not to move is in check.
    if (new Chess(fen).inCheck()) return null;
    new Chess(out);
    return out;
  } catch {
    return null;
  }
}

/** A plain retreat: a quiet move of a piece that was attacked, back towards its own side. */
export function isPlainRetreat(fenBefore: string, uci: string): boolean {
  const c = new Chess(fenBefore);
  const from = uci.slice(0, 2) as Square, to = uci.slice(2, 4) as Square;
  const piece = c.get(from);
  if (!piece || piece.type === "p" || c.get(to)) return false;
  const passed = nullMoveFen(fenBefore);
  if (!passed) return false;
  const attacked = captureGain(new Chess(passed), from) > 0;
  const back = piece.color === "w" ? Number(to[1]) < Number(from[1]) : Number(to[1]) > Number(from[1]);
  return attacked && back;
}

export type ThreatKind = "mate" | "material";

/**
 * What a move threatens, from the search of the position where its side moves again:
 * checkmate, or a big enough gain over both `after` (what the move is worth) and `before`
 * (what was already on offer), so it's a new threat and not one that was there anyway.
 */
export function threatKind(lines: StoredLine[] | undefined, before: number, after: number, t: ReviewSettings["tricky"]): ThreatKind | null {
  const l = lines?.[0];
  if (!l) return null;
  if (l.score.mate !== undefined) return l.score.mate > 0 ? "mate" : null;
  const v = winChance(l.score);
  return v - after >= t.threatGain && v - before >= t.newThreat ? "material" : null;
}

/** The shallow depth that stands in for what most players at this rating see. */
export function shallowDepthFor(rating: number, t: ReviewSettings["tricky"]): number {
  return rating < 1200 ? t.shallowDepth.below1200 : rating <= 1800 ? t.shallowDepth.upTo1800 : t.shallowDepth.above;
}
