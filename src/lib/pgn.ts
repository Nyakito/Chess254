import { Chess, type Move } from "chess.js";

export interface PlyInfo {
  ply: number; // 1 = White's first move
  san: string;
  uci: string; // e.g. "e7e8q"
  from: string;
  to: string;
  color: "w" | "b";
  fenBefore: string;
  fenAfter: string;
  flags: { capture: boolean; castle: boolean; enPassant: boolean; promotion: boolean };
}

export interface ParsedGame {
  headers: Record<string, string>;
  startFen: string;
  plies: PlyInfo[];
  /** How the final position ended on the board, if it did. */
  ending: "checkmate" | "stalemate" | "insufficient" | "threefold" | "fifty" | null;
}

export class PgnError extends Error {}

/** Split a file that may hold several games into one PGN string per game. */
export function splitPgn(text: string): string[] {
  const lines = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const games: string[][] = [];
  let cur: string[] = [];
  let hasMoves = false;
  for (const line of lines) {
    const isHeader = /^\s*\[/.test(line);
    // A header line after move text starts the next game.
    if (isHeader && hasMoves) {
      games.push(cur);
      cur = [];
      hasMoves = false;
    }
    if (!isHeader && line.trim()) hasMoves = true;
    cur.push(line);
  }
  games.push(cur);
  return games.map((g) => g.join("\n").trim()).filter(Boolean);
}

export function parseGame(pgn: string): ParsedGame {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (e) {
    throw new PgnError(friendlyError(e));
  }
  const headers = chess.getHeaders();
  const history = chess.history({ verbose: true }) as Move[];
  const startFen = history[0]?.before ?? (headers.FEN || chess.fen());
  if (history.length === 0 && !headers.FEN) throw new PgnError("This PGN has no moves.");
  const plies = history.map((m, i) => ({
    ply: i + 1,
    san: m.san,
    uci: m.from + m.to + (m.promotion ?? ""),
    from: m.from,
    to: m.to,
    color: m.color,
    fenBefore: m.before,
    fenAfter: m.after,
    flags: {
      capture: m.isCapture() || m.isEnPassant(),
      castle: m.isKingsideCastle() || m.isQueensideCastle(),
      enPassant: m.isEnPassant(),
      promotion: m.isPromotion(),
    },
  }));
  return { headers, startFen, plies, ending: endingOf(chess) };
}

function endingOf(c: Chess): ParsedGame["ending"] {
  if (c.isCheckmate()) return "checkmate";
  if (c.isStalemate()) return "stalemate";
  if (c.isInsufficientMaterial()) return "insufficient";
  if (c.isThreefoldRepetition()) return "threefold";
  if (c.isDrawByFiftyMoves()) return "fifty";
  return null;
}

function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const m = /Invalid move in PGN: (\S+)/i.exec(msg);
  if (m) return `The move "${m[1]}" isn't legal in that position. Check the PGN is complete and unedited.`;
  return "That doesn't look like a valid PGN. Paste the whole game, including the moves.";
}

/** A short title for a game: "Alice vs Bob, 1-0". */
export function gameTitle(h: Record<string, string>): string {
  const w = h.White && h.White !== "?" ? h.White : "White";
  const b = h.Black && h.Black !== "?" ? h.Black : "Black";
  const r = h.Result && h.Result !== "*" ? `, ${h.Result}` : "";
  return `${w} vs ${b}${r}`;
}
