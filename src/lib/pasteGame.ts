import { db, type Color, type GameRecord } from "../db";
import { bookExit, bookInfo, loadOpenings } from "../review/openings";
import type { ParsedGame } from "./pgn";

/** A stable id for a pasted game, so pasting it twice opens the same review. */
export function pasteId(pgn: string): string {
  const s = pgn.replace(/\s+/g, " ").trim();
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `paste:${(h >>> 0).toString(36)}`;
}

/** Which side the user played, if a name in the PGN matches their username. */
export function sideFromNames(game: ParsedGame, username?: string): Color | null {
  const u = username?.toLowerCase();
  if (!u) return null;
  if (game.headers.White?.toLowerCase() === u) return "w";
  if (game.headers.Black?.toLowerCase() === u) return "b";
  return null;
}

/** Save a pasted game so its review is kept. Pasted games don't count in weekly stats. */
export async function savePastedGame(pgn: string, game: ParsedGame, side: Color, username?: string): Promise<string> {
  const id = pasteId(pgn);
  const existing = await db.games.get(id);
  if (existing) {
    if (existing.userColor !== side) await db.games.update(id, { userColor: side });
    return id;
  }
  const h = game.headers;
  const openings = await loadOpenings().catch(() => null);
  const info = openings ? bookInfo(openings, game.plies.map((p) => p.fenAfter)).opening : null;
  const elo = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
  const rec: GameRecord = {
    id,
    source: "paste",
    pgn,
    endTime: Date.now(),
    timeClass: "unknown",
    timeControl: h.TimeControl ?? "",
    rated: false,
    white: { username: h.White && h.White !== "?" ? h.White : "White", rating: elo(h.WhiteElo) },
    black: { username: h.Black && h.Black !== "?" ? h.Black : "Black", rating: elo(h.BlackElo) },
    userColor: side,
    owner: username?.toLowerCase() ?? "",
    eco: info?.eco,
    opening: info?.name,
    book: openings ? bookExit(openings, game.plies) : undefined,
    isNew: false,
    addedAt: Date.now(),
  };
  await db.games.add(rec);
  return id;
}
