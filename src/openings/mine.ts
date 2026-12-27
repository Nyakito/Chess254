import type { Color, GameRecord } from "../db";
import { outcome } from "../lib/format";
import { openingFamily } from "../review/openings";
import { COURSES, type Course } from "./courses";

export interface Record3 { win: number; draw: number; loss: number }

export interface Deviation {
  /** The position where I left book, and my move there. */
  fen: string;
  san: string;
  /** 1-based ply of the move that left book. */
  ply: number;
  count: number;
  /** The latest game where it happened, to open at that move. */
  gameId: string;
}

export interface MyOpening {
  color: Color;
  family: string;
  games: number;
  record: Record3;
  /** Points per game, 0 to 1. */
  score: number;
  variations: { name: string; games: number; record: Record3 }[];
  /** Games where I left book first, and where my opponent did. */
  leftByMe: number;
  leftByOpponent: number;
  /** Average move number where the game left book. */
  avgExitMove: number | null;
  /** Where I most often leave book, if it happened at least twice in the same position. */
  usualDeviation: Deviation | null;
  course: Course | null;
  latestGameId: string;
}

const mine = (g: GameRecord) => (g.userColor === "w" ? g.white : g.black);
export const moveNumber = (ply: number) => Math.ceil(ply / 2);
/** "6.h3" or "6...h6" for a 1-based ply. */
export const moveLabel = (ply: number, san: string) => `${moveNumber(ply)}${ply % 2 ? "." : "..."}${san}`;

function add(r: Record3, g: GameRecord) {
  r[outcome(mine(g).result)]++;
}

/**
 * My openings from my games: grouped by my colour and the opening family, since the Sicilian
 * as Black and the Sicilian faced as White are different things. Games arrive newest first.
 */
export function myOpenings(games: GameRecord[]): MyOpening[] {
  const groups = new Map<string, GameRecord[]>();
  for (const g of games) {
    if (!g.opening) continue;
    const key = `${g.userColor}|${openingFamily(g.opening)}`;
    groups.set(key, [...(groups.get(key) ?? []), g]);
  }
  const out: MyOpening[] = [];
  for (const [key, list] of groups) {
    const [color, family] = key.split("|") as [Color, string];
    const record: Record3 = { win: 0, draw: 0, loss: 0 };
    const vars = new Map<string, { games: number; record: Record3 }>();
    let leftByMe = 0, leftByOpponent = 0, exitSum = 0, exits = 0;
    const devs = new Map<string, Deviation>();
    for (const g of list) {
      add(record, g);
      const v = vars.get(g.opening!) ?? { games: 0, record: { win: 0, draw: 0, loss: 0 } };
      v.games++;
      add(v.record, g);
      vars.set(g.opening!, v);
      const b = g.book;
      if (!b?.outSan || !b.outFen) continue;
      const ply = b.plies + 1;
      exits++;
      exitSum += moveNumber(ply);
      // Ply 1 is White's: an odd ply out of book was played by White.
      const byMe = (ply % 2 === 1) === (color === "w");
      if (!byMe) { leftByOpponent++; continue; }
      leftByMe++;
      const k = `${b.outFen.split(" ").slice(0, 4).join(" ")}|${b.outSan}`;
      const d = devs.get(k);
      if (d) d.count++;
      else devs.set(k, { fen: b.outFen, san: b.outSan, ply, count: 1, gameId: g.id });
    }
    const usual = [...devs.values()].sort((a, b) => b.count - a.count || a.ply - b.ply)[0];
    out.push({
      color, family, games: list.length, record,
      score: (record.win + record.draw / 2) / list.length,
      variations: [...vars].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.games - a.games || a.name.localeCompare(b.name)),
      leftByMe, leftByOpponent,
      avgExitMove: exits ? Math.round((exitSum / exits) * 10) / 10 : null,
      usualDeviation: usual && usual.count >= 2 ? usual : null,
      course: COURSES.find((c) => c.side === color && list.some((g) => c.match.test(g.opening!))) ?? null,
      latestGameId: list[0].id,
    });
  }
  return out.sort((a, b) => b.games - a.games || a.family.localeCompare(b.family));
}
