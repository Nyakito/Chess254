import { Chess, type Move, type Square } from "chess.js";

/** Piece values used for sacrifices and motifs: pawn 1, knight and bishop 3, rook 5, queen 9. */
export const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/**
 * What the side to move can win by capturing on `sq`, with both sides recapturing with their
 * cheapest piece and stopping when it no longer pays (a static exchange count). Uses legal moves,
 * so pinned pieces don't take part. Never below 0: the side to move can always decline.
 */
export function captureGain(c: Chess, sq: Square): number {
  const target = c.get(sq);
  if (!target || target.type === "k") return 0;
  const caps = c.moves({ verbose: true }).filter((m) => m.to === sq && m.captured);
  if (caps.length === 0) return 0;
  // Cheapest attacker first; promotions count as the new piece.
  caps.sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
  const m = caps[0];
  c.move(m);
  const gain = VALUE[target.type] + (m.promotion ? VALUE[m.promotion] - 1 : 0) - captureGain(c, sq);
  c.undo();
  return Math.max(0, gain);
}

/** The most the side to move can win with one capture, and where. Pawns taken don't count when `piecesOnly`. */
export function bestCapture(c: Chess, piecesOnly = false): { square: Square | null; gain: number } {
  let best: { square: Square | null; gain: number } = { square: null, gain: 0 };
  const seen = new Set<string>();
  for (const m of c.moves({ verbose: true })) {
    if (!m.captured || seen.has(m.to)) continue;
    seen.add(m.to);
    if (piecesOnly && m.captured === "p") continue;
    const g = captureGain(c, m.to as Square);
    if (g > best.gain) best = { square: m.to as Square, gain: g };
  }
  return best;
}

/**
 * Material a move offers the opponent: what they can win by taking afterwards, less what the
 * move itself captured. Giving up only pawns doesn't count, so pawn captures are ignored.
 * 0 when the opponent could already win that much before the move.
 */
export function materialOffered(fenBefore: string, uci: string): number {
  const c = new Chess(fenBefore);
  let m: Move;
  try {
    m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return 0;
  }
  const after = bestCapture(c, true).gain;
  if (after === 0) return 0;
  const taken = m.captured ? VALUE[m.captured] : 0;
  // Was that already on offer? Look from the opponent's side in the position before the move.
  const already = opponentGainBefore(fenBefore);
  if (already >= after) return 0;
  return after - taken;
}

function opponentGainBefore(fen: string): number {
  const parts = fen.split(" ");
  const c = new Chess(fen);
  if (c.inCheck()) return 0;
  parts[1] = parts[1] === "w" ? "b" : "w";
  parts[3] = "-";
  try {
    return bestCapture(new Chess(parts.join(" ")), true).gain;
  } catch {
    return 0;
  }
}
