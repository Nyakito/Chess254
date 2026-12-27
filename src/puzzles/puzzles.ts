import { Chess } from "chess.js";

/**
 * Puzzles from the Lichess puzzle database (CC0), picked by scripts/build-puzzles.py and stored
 * as one JSON file per 100-point rating band in public/puzzles/.
 *
 * A Lichess puzzle's FEN is the position before the opponent's move: the first move in `moves`
 * is played automatically, and the solver's moves start at the second.
 */
export interface Puzzle {
  id: string;
  fen: string;
  moves: string[];
  rating: number;
  themes: string[];
}

export interface PuzzleMeta {
  source: string;
  themes: string[];
  bands: { from: number; count: number; bytes: number }[];
  step: number;
  total: number;
}

type Row = [string, string, string, number, number[]];

const BASE = import.meta.env.BASE_URL;
/** Same name as the service worker's runtime cache, so downloaded files are served from it. */
export const PUZZLE_CACHE = "chess254-puzzles";
export const puzzleUrl = (file: string) => `${BASE}puzzles/${file}`;

let metaPromise: Promise<PuzzleMeta> | null = null;
const bandCache = new Map<number, Promise<Puzzle[]>>();

/** Fetch from the network, or from the offline download when there is no service worker to do it. */
async function getJson<T>(file: string): Promise<T> {
  const url = puzzleUrl(file);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } catch (e) {
    const hit = typeof caches !== "undefined" ? await caches.match(url) : undefined;
    if (hit) return (await hit.json()) as T;
    throw e;
  }
}

export function loadMeta(): Promise<PuzzleMeta> {
  metaPromise ??= getJson<PuzzleMeta>("meta.json").catch((e) => { metaPromise = null; throw e; });
  return metaPromise;
}

export function loadBand(meta: PuzzleMeta, from: number): Promise<Puzzle[]> {
  let p = bandCache.get(from);
  if (!p) {
    p = getJson<Row[]>(`r${from}.json`)
      .then((rows) => rows.map(([id, fen, moves, rating, t]) => ({ id, fen, moves: moves.split(" "), rating, themes: t.map((i) => meta.themes[i]) })))
      .catch((e) => { bandCache.delete(from); throw e; });
    bandCache.set(from, p);
  }
  return p;
}

/** Bands ordered by distance from a rating: its own band first, then outwards. */
export function bandsNear(meta: PuzzleMeta, rating: number): number[] {
  const gap = (from: number) => Math.max(0, from - rating, rating - (from + meta.step - 1));
  const mid = (from: number) => Math.abs(from + meta.step / 2 - rating);
  return meta.bands
    .filter((b) => b.count > 0)
    .map((b) => b.from)
    .sort((a, b) => gap(a) - gap(b) || mid(a) - mid(b) || a - b);
}

export interface PickOptions {
  rating: number;
  /** A theme, or several joined by "+" that must all match, such as "middlegame+sacrifice". */
  theme?: string;
  /** Puzzles already done, to skip. */
  seen: Set<string>;
  /** How far from the rating a puzzle may be before looking further out. */
  spread?: number;
  random?: () => number;
}

/**
 * Pick a puzzle near a rating, optionally with a theme. Loads the nearest band first and widens
 * outwards until a puzzle not seen yet turns up. When every one has been seen, seen ones are allowed.
 */
export async function pickPuzzle(meta: PuzzleMeta, o: PickOptions): Promise<Puzzle | null> {
  const random = o.random ?? Math.random;
  const spread = o.spread ?? 150;
  const want = o.theme ? o.theme.split("+") : [];
  const fits = (p: Puzzle) => want.every((t) => p.themes.includes(t));
  let fallback: Puzzle[] = [];
  for (const from of bandsNear(meta, o.rating)) {
    const band = (await loadBand(meta, from)).filter(fits);
    const fresh = band.filter((p) => !o.seen.has(p.id));
    const close = fresh.filter((p) => Math.abs(p.rating - o.rating) <= spread);
    const pool = close.length ? close : fresh;
    if (pool.length) return pool[Math.floor(random() * pool.length)];
    if (!fallback.length) fallback = band;
  }
  return fallback.length ? fallback[Math.floor(random() * fallback.length)] : null;
}

/** The side the solver plays: the one to move after the opponent's first move. */
export function solverColor(p: Puzzle): "w" | "b" {
  return p.fen.split(" ")[1] === "w" ? "b" : "w";
}

/**
 * Is `uci` right at solution index `i` (an odd index: the solver's moves)? The listed move is
 * right, and so is any move that gives checkmate. A promotion to the right square counts even if
 * the solution under-promotes, since the board always promotes to a queen.
 */
export function checkMove(p: Puzzle, fenBefore: string, i: number, uci: string): "right" | "mate" | "wrong" {
  const want = p.moves[i];
  if (!want) return "wrong";
  if (uci === want || (want.length === 5 && uci.slice(0, 4) === want.slice(0, 4))) return "right";
  try {
    const c = new Chess(fenBefore);
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (c.isCheckmate()) return "mate";
  } catch {
    // An illegal move is simply wrong.
  }
  return "wrong";
}

/** Names for the themes shown in the app. */
export const THEME_NAMES: Record<string, string> = {
  mateIn1: "Mate in 1", mateIn2: "Mate in 2", mateIn3: "Mate in 3", mate: "Checkmate",
  backRankMate: "Back-rank mate", smotheredMate: "Smothered mate", fork: "Fork", pin: "Pin", skewer: "Skewer",
  discoveredAttack: "Discovered attack", doubleCheck: "Double check", hangingPiece: "Free piece",
  trappedPiece: "Trapped piece", sacrifice: "Sacrifice", deflection: "Deflection", attraction: "Attraction",
  clearance: "Clearance", interference: "Interference", intermezzo: "In-between move", quietMove: "Quiet move",
  defensiveMove: "Defence", xRayAttack: "X-ray", zugzwang: "Zugzwang", promotion: "Promotion",
  advancedPawn: "Advanced pawn", kingsideAttack: "Kingside attack", queensideAttack: "Queenside attack",
  exposedKing: "Exposed king", capturingDefender: "Remove the defender", opening: "Opening",
  middlegame: "Middlegame", endgame: "Endgame", pawnEndgame: "Pawn endgame", rookEndgame: "Rook endgame",
  bishopEndgame: "Bishop endgame", knightEndgame: "Knight endgame", queenEndgame: "Queen endgame",
  short: "Short (2 moves)", long: "Long (3 moves)", veryLong: "Very long", crushing: "Crushing",
  advantage: "Advantage", equality: "Equalise",
};

/** The themes offered in "By theme", grouped as on the screen. */
export const THEME_GROUPS: { title: string; themes: string[] }[] = [
  { title: "Tactics", themes: ["fork", "pin", "skewer", "discoveredAttack", "doubleCheck", "hangingPiece", "trappedPiece", "sacrifice", "deflection", "attraction", "capturingDefender", "clearance", "interference", "intermezzo", "xRayAttack", "quietMove", "zugzwang", "defensiveMove"] },
  { title: "Checkmates", themes: ["mateIn1", "mateIn2", "mateIn3", "backRankMate", "smotheredMate", "exposedKing", "kingsideAttack"] },
  { title: "Phases", themes: ["opening", "middlegame", "endgame", "pawnEndgame", "rookEndgame", "bishopEndgame", "knightEndgame", "queenEndgame", "promotion", "advancedPawn"] },
];

/** "middlegame+sacrifice" reads "Middlegame: Sacrifice". */
export const themeName = (t: string) => t.split("+").map((x) => THEME_NAMES[x] ?? x).join(": ");
