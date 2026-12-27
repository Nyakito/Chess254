import type { GameRecord, TimeClass } from "../db";
import { outcome } from "../lib/format";
import { Chess } from "chess.js";
import { openingFamily } from "../review/openings";
import type { Label, StoredReview } from "../review/types";

export type WeekFilter = "all" | Exclude<TimeClass, "unknown">;
export const TIME_CLASSES: Exclude<TimeClass, "unknown">[] = ["bullet", "blitz", "rapid", "daily"];

const DAY = 86_400_000;

/** Monday 00:00 in the user's local time, for the week holding `ms`. */
export function weekStart(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  const sinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - sinceMonday);
  return d.getTime();
}

/** The next Monday 00:00, counted in calendar days so a daylight-saving change can't shift it. */
export function weekEnd(start: number): number {
  const d = new Date(start);
  d.setDate(d.getDate() + 7);
  return d.getTime();
}

export function previousWeek(start: number): number {
  return weekStart(start - DAY);
}

const mine = (g: GameRecord) => (g.userColor === "w" ? g.white : g.black);
const theirs = (g: GameRecord) => (g.userColor === "w" ? g.black : g.white);
const scoreOf = (g: GameRecord) => ({ win: 1, draw: 0.5, loss: 0 })[outcome(mine(g).result)];

export interface RatingChange {
  timeClass: Exclude<TimeClass, "unknown">;
  from: number;
  to: number;
  change: number;
  /** No rated game before this week was found, so it's measured from this week's first game. */
  fromFirstGame: boolean;
}

export interface OpponentPick {
  game: GameRecord;
  rating: number;
  result: "win" | "draw" | "loss";
}

export interface OpeningLine {
  name: string;
  games: number;
  score: number; // 0..1
}

export interface WeekMoment {
  gameId: string;
  ply: number;
  san: string;
  label: Label;
  /** Board after the move, and the move's squares, for the small board. */
  fen: string;
  from: string;
  to: string;
  loss: number;
}

export interface WeekReport {
  start: number;
  end: number;
  filter: WeekFilter;
  games: GameRecord[];
  record: { total: number; win: number; draw: number; loss: number; winRate: number | null };
  ratings: RatingChange[];
  openings: { white: OpeningLine | null; black: OpeningLine | null; best: OpeningLine | null; worst: OpeningLine | null };
  strongest: OpponentPick | null;
  weakest: OpponentPick | null;
  bestWin: OpponentPick | null;
  toughestLoss: OpponentPick | null;
  avgOpponent: { timeClass: string; rating: number }[];
  byColour: { w: { games: number; winRate: number | null }; b: { games: number; winRate: number | null } };
  endings: { reason: string; count: number }[];
  longestStreak: number;
  bestDay: { name: string; games: number; winRate: number } | null;
  bestTime: { name: string; games: number; winRate: number } | null;
  /** Seconds at the board, from the PGN's start and end times. Daily games aren't counted. */
  timePlayed: number | null;
  reviewed: number;
  /** Null when no game of the week is reviewed: never a made-up 0. */
  labels: Record<"brilliant" | "great" | "miss" | "mistake" | "blunder", number> | null;
  accuracy: { all: number | null; w: number | null; b: number | null } | null;
  mostAccurate: { game: GameRecord; accuracy: number } | null;
  bestMove: WeekMoment | null;
  costliest: WeekMoment | null;
  suggestion: { text: string; action: "patterns" | "time" | "review" | null } | null;
}

/** Everything in the weekly report for one week. Pasted games never count. */
export function weekReport(all: GameRecord[], reviews: Map<string, StoredReview>, start: number, filter: WeekFilter = "all"): WeekReport {
  const end = weekEnd(start);
  const synced = all.filter((g) => g.source === "chesscom" && (filter === "all" || g.timeClass === filter));
  const games = synced.filter((g) => g.endTime >= start && g.endTime < end).sort((a, b) => a.endTime - b.endTime);
  const results = games.map((g) => outcome(mine(g).result));
  const win = results.filter((r) => r === "win").length;
  const draw = results.filter((r) => r === "draw").length;
  const loss = results.length - win - draw;

  const reviewedGames = games.filter((g) => reviews.has(g.id));

  return {
    start, end, filter, games,
    record: { total: games.length, win, draw, loss, winRate: games.length ? win / games.length : null },
    ratings: ratingChanges(synced, games, start),
    openings: openingStats(games),
    ...opponents(games),
    avgOpponent: TIME_CLASSES.map((tc) => {
      const rs = games.filter((g) => g.timeClass === tc).map((g) => theirs(g).rating).filter((r): r is number => !!r);
      return { timeClass: tc, rating: rs.length ? Math.round(rs.reduce((a, b) => a + b, 0) / rs.length) : 0 };
    }).filter((x) => x.rating > 0),
    byColour: {
      w: colourStats(games.filter((g) => g.userColor === "w")),
      b: colourStats(games.filter((g) => g.userColor === "b")),
    },
    endings: endings(games),
    longestStreak: longestStreak(results),
    ...bestSlots(games),
    timePlayed: timePlayed(games),
    reviewed: reviewedGames.length,
    ...reviewedStats(reviewedGames, reviews),
    suggestion: null,
  };
}

/** Add the suggestion, which needs the whole report. */
export function withSuggestion(r: WeekReport): WeekReport {
  return { ...r, suggestion: suggest(r) };
}

function ratingChanges(synced: GameRecord[], week: GameRecord[], start: number): RatingChange[] {
  const out: RatingChange[] = [];
  for (const tc of TIME_CLASSES) {
    const rated = week.filter((g) => g.rated && g.timeClass === tc && mine(g).rating);
    if (!rated.length) continue;
    const to = mine(rated[rated.length - 1]).rating!;
    // chess.com gives the rating after each game, so measure from the last rated game before the week.
    const before = synced
      .filter((g) => g.rated && g.timeClass === tc && g.endTime < start && mine(g).rating)
      .sort((a, b) => b.endTime - a.endTime)[0];
    const from = before ? mine(before).rating! : mine(rated[0]).rating!;
    out.push({ timeClass: tc, from, to, change: to - from, fromFirstGame: !before });
  }
  return out;
}

function openingStats(games: GameRecord[]): WeekReport["openings"] {
  const byName = (list: GameRecord[]) => {
    const m = new Map<string, { games: number; points: number }>();
    for (const g of list) {
      if (!g.opening) continue;
      const name = openingFamily(g.opening);
      const e = m.get(name) ?? { games: 0, points: 0 };
      e.games++;
      e.points += scoreOf(g);
      m.set(name, e);
    }
    return [...m].map(([name, e]) => ({ name, games: e.games, score: e.points / e.games }));
  };
  const most = (l: OpeningLine[]) => l.sort((a, b) => b.games - a.games || b.score - a.score)[0] ?? null;
  const enough = byName(games).filter((o) => o.games >= 3);
  const sorted = [...enough].sort((a, b) => b.score - a.score || b.games - a.games);
  return {
    white: most(byName(games.filter((g) => g.userColor === "w"))),
    black: most(byName(games.filter((g) => g.userColor === "b"))),
    best: sorted[0] ?? null,
    worst: sorted.length > 1 ? sorted[sorted.length - 1] : null,
  };
}

function opponents(games: GameRecord[]) {
  const picks: OpponentPick[] = games
    .filter((g) => theirs(g).rating)
    .map((g) => ({ game: g, rating: theirs(g).rating!, result: outcome(mine(g).result) }));
  const byRating = [...picks].sort((a, b) => b.rating - a.rating);
  const wins = byRating.filter((p) => p.result === "win");
  const losses = byRating.filter((p) => p.result === "loss");
  return {
    strongest: byRating[0] ?? null,
    weakest: byRating.length > 1 ? byRating[byRating.length - 1] : null,
    bestWin: wins[0] ?? null,
    toughestLoss: losses[losses.length - 1] ?? null,
  };
}

function colourStats(gs: GameRecord[]) {
  return { games: gs.length, winRate: gs.length ? gs.filter((g) => outcome(mine(g).result) === "win").length / gs.length : null };
}

const ENDING_NAMES: Record<string, string> = {
  checkmated: "Checkmate", resigned: "Resignation", timeout: "Time", abandoned: "Abandoned",
  agreed: "Draw by agreement", repetition: "Draw by repetition", stalemate: "Stalemate",
  insufficient: "Insufficient material", "50move": "50-move rule", timevsinsufficient: "Time vs insufficient material",
};

function endings(games: GameRecord[]): WeekReport["endings"] {
  const m = new Map<string, number>();
  for (const g of games) {
    // The code of the side that didn't win says how it ended.
    const code = g.white.result === "win" ? g.black.result : g.black.result === "win" ? g.white.result : g.white.result;
    const name = ENDING_NAMES[code ?? ""] ?? "Other";
    m.set(name, (m.get(name) ?? 0) + 1);
  }
  return [...m].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
}

function longestStreak(results: string[]): number {
  let best = 0, run = 0;
  for (const r of results) {
    run = r === "win" ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SLOTS: [string, number, number][] = [["Morning", 5, 12], ["Afternoon", 12, 17], ["Evening", 17, 22], ["Night", 22, 29]];

/** Highest win rate by day and by time of day, only where there are at least 5 games. */
function bestSlots(games: GameRecord[]) {
  const pick = (key: (g: GameRecord) => string) => {
    const m = new Map<string, GameRecord[]>();
    for (const g of games) m.set(key(g), [...(m.get(key(g)) ?? []), g]);
    const ok = [...m].filter(([, gs]) => gs.length >= 5)
      .map(([name, gs]) => ({ name, games: gs.length, winRate: gs.filter((g) => outcome(mine(g).result) === "win").length / gs.length }))
      .sort((a, b) => b.winRate - a.winRate || b.games - a.games);
    return ok[0] ?? null;
  };
  return {
    bestDay: pick((g) => DAYS[new Date(g.endTime).getDay()]),
    bestTime: pick((g) => {
      const h = new Date(g.endTime).getHours();
      return SLOTS.find(([, a, b]) => (h >= a && h < b) || (h + 24 >= a && h + 24 < b))![0];
    }),
  };
}

/** Sum of game lengths from the PGN's UTC start and end times. */
function timePlayed(games: GameRecord[]): number | null {
  let total = 0, any = false;
  for (const g of games) {
    if (g.timeClass === "daily") continue;
    const h = (k: string) => new RegExp(`\\[${k} "([^"]+)"\\]`).exec(g.pgn)?.[1];
    const date = h("UTCDate") ?? h("Date"), start = h("UTCTime") ?? h("StartTime");
    const endDate = h("EndDate"), endTime = h("EndTime");
    if (!date || !start || !endDate || !endTime) continue;
    const a = Date.parse(`${date.replaceAll(".", "-")}T${start}Z`);
    const b = Date.parse(`${endDate.replaceAll(".", "-")}T${endTime}Z`);
    if (Number.isFinite(a) && Number.isFinite(b) && b >= a && b - a < DAY) {
      total += (b - a) / 1000;
      any = true;
    }
  }
  return any ? total : null;
}

function reviewedStats(games: GameRecord[], reviews: Map<string, StoredReview>) {
  if (!games.length) return { labels: null, accuracy: null, mostAccurate: null, bestMove: null, costliest: null };
  const labels = { brilliant: 0, great: 0, miss: 0, mistake: 0, blunder: 0 };
  const acc: Record<"w" | "b", number[]> = { w: [], b: [] };
  let mostAccurate: WeekReport["mostAccurate"] = null;
  let bestMove: WeekMoment | null = null, costliest: WeekMoment | null = null;
  const rank: Partial<Record<Label, number>> = { brilliant: 2, great: 1 };

  for (const g of games) {
    const r = reviews.get(g.id)!;
    const a = r.accuracy[g.userColor];
    if (a !== null) {
      acc[g.userColor].push(a);
      if (!mostAccurate || a > mostAccurate.accuracy) mostAccurate = { game: g, accuracy: a };
    }
    r.moves.forEach((m, i) => {
      const fenBefore = r.positions[i]?.fen;
      if (!fenBefore || fenBefore.split(" ")[1] !== g.userColor) return;
      if (m.label in labels) labels[m.label as keyof typeof labels]++;
      const moment = () => momentOf(r, i, g.id, m.ply, m.label, m.loss);
      if (rank[m.label] && (!bestMove || rank[m.label]! > rank[bestMove.label]!)) bestMove = moment();
      if (m.label === "blunder" && (!costliest || m.loss > costliest.loss)) costliest = moment();
    });
  }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  return { labels, accuracy: { all: avg([...acc.w, ...acc.b]), w: avg(acc.w), b: avg(acc.b) }, mostAccurate, bestMove, costliest };
}

/** The move at `index`, found by matching the stored positions before and after it. */
function momentOf(r: StoredReview, index: number, gameId: string, ply: number, label: Label, loss: number): WeekMoment | null {
  const before = r.positions[index]?.fen, after = r.positions[index + 1]?.fen;
  if (!before || !after) return null;
  const key = (f: string) => f.split(" ").slice(0, 4).join(" ");
  const m = new Chess(before).moves({ verbose: true }).find((x) => key(x.after) === key(after));
  return m ? { gameId, ply, san: m.san, label, fen: m.after, from: m.from, to: m.to, loss } : null;
}

function suggest(r: WeekReport): WeekReport["suggestion"] {
  if (!r.record.total) return null;
  if (!r.labels) return { text: `Review this week's games to see your mistakes and best moves.`, action: "review" };
  if (r.labels.miss >= 3) return { text: `You missed ${r.labels.miss} winning chances. Practise spotting tactics from your own games.`, action: "patterns" };
  if (r.labels.blunder >= 3) return { text: `${r.labels.blunder} blunders this week. Drill the patterns behind them.`, action: "patterns" };
  const time = r.endings.find((e) => e.reason === "Time");
  if (time && time.count >= 3) return { text: `${time.count} games ended on time. See where your clock goes.`, action: "time" };
  if (r.record.winRate !== null && r.record.winRate >= 0.6) return { text: "A strong week. Keep the habit going.", action: null };
  return { text: "Look at the costliest blunder and play it out again.", action: "patterns" };
}
