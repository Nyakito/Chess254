import type { GameRecord } from "../db";
import { moveTimes, parseClocks, parseTimeControl } from "../lib/clock";
import { outcome } from "../lib/format";
import type { Label } from "../review/types";
import type { ReviewedGame } from "./patterns";

const ERRORS: Label[] = ["mistake", "miss", "blunder"];

export interface ClockBucket {
  name: string;
  /** Moves made with less than this many seconds left (the last bucket has no limit). */
  under: number;
  moves: number;
  errors: number;
  blunders: number;
}

export interface LongThink {
  gameId: string;
  ply: number;
  san: string;
  spent: number;
  /** Share of the starting time spent on this one move. */
  share: number;
  label: Label;
  endTime: number;
}

export interface TimeReport {
  /** Reviewed games that have a clock for every move (daily games have none). */
  games: number;
  buckets: ClockBucket[];
  /** My slowest moves, slowest first, and whether the time paid off. */
  longThinks: LongThink[];
  /** Average share of my time used in the opening, middlegame and endgame (by move number). */
  phases: { name: string; share: number }[];
  /** All synced games, reviewed or not: how many I lost on time. */
  lostOnTime: number;
  finished: number;
  verdict: string | null;
}

const BUCKETS: [string, number][] = [["Under 10 s", 10], ["10 to 30 s", 30], ["30 s to 1 min", 60], ["Over 1 min", Infinity]];

export function timeReport(reviewed: ReviewedGame[], allGames: GameRecord[]): TimeReport {
  const buckets: ClockBucket[] = BUCKETS.map(([name, under]) => ({ name, under, moves: 0, errors: 0, blunders: 0 }));
  const thinks: LongThink[] = [];
  const phaseSpent = [0, 0, 0];
  let total = 0, games = 0;

  for (const { game, parsed, review } of reviewed) {
    if (game.timeClass === "daily") continue;
    const tc = parseTimeControl(game.timeControl || parsed.headers.TimeControl);
    const clocks = tc && parseClocks(game.pgn, parsed.plies.length);
    if (!tc || !clocks) continue;
    games++;
    moveTimes(clocks, tc).forEach((t, i) => {
      const ply = parsed.plies[i];
      const m = review.moves[i];
      if (!ply || !m || ply.color !== game.userColor) return;
      if (m.label === "book" || m.label === "forced") return;
      const b = buckets.find((x) => t.left < x.under)!;
      b.moves++;
      if (ERRORS.includes(m.label)) b.errors++;
      if (m.label === "blunder") b.blunders++;
      const moveNo = Math.ceil(ply.ply / 2);
      phaseSpent[moveNo <= 12 ? 0 : moveNo <= 30 ? 1 : 2] += t.spent;
      total += t.spent;
      // A long think: at least 30 s and at least a tenth of the starting time.
      if (t.spent >= 30 && t.spent >= tc.base * 0.1) {
        thinks.push({ gameId: game.id, ply: ply.ply, san: ply.san, spent: t.spent, share: t.spent / tc.base, label: m.label, endTime: game.endTime });
      }
    });
  }

  const finished = allGames.filter((g) => g.source === "chesscom" && g.timeClass !== "daily");
  const lostOnTime = finished.filter((g) => {
    const me = g.userColor === "w" ? g.white : g.black;
    return me.result === "timeout" && outcome(me.result) === "loss";
  }).length;

  return {
    games,
    buckets,
    longThinks: thinks.sort((a, b) => b.spent - a.spent).slice(0, 5),
    phases: ["Opening", "Middlegame", "Endgame"].map((name, i) => ({ name, share: total ? phaseSpent[i] / total : 0 })),
    lostOnTime,
    finished: finished.length,
    verdict: verdict(buckets),
  };
}

/** Compare the error rate with little time left against the rest. Only said when there are enough moves to mean something. */
function verdict(b: ClockBucket[]): string | null {
  const low = { moves: b[0].moves + b[1].moves, errors: b[0].errors + b[1].errors };
  const rest = { moves: b[2].moves + b[3].moves, errors: b[2].errors + b[3].errors };
  if (low.moves < 10 || rest.moves < 10) return null;
  const lowRate = low.errors / low.moves, restRate = rest.errors / rest.moves;
  if (lowRate === 0 && restRate === 0) return "No mistakes in any clock situation. Well played.";
  if (restRate === 0) return `With under 30 seconds left, ${pct(lowRate)} of your moves are mistakes. With more time, none.`;
  const ratio = lowRate / restRate;
  if (ratio >= 1.5) return `You make ${ratio.toFixed(1)}× as many mistakes with under 30 seconds left. Save time early.`;
  if (ratio <= 0.67) return "You play well when short of time. Your mistakes come with plenty of time left.";
  return "Your clock doesn't change your play much: mistakes come at the same rate with little or lots of time.";
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;

/** "1 min 05 s", "42 s". */
export function formatSeconds(s: number): string {
  const r = Math.round(s);
  return r >= 60 ? `${Math.floor(r / 60)} min ${String(r % 60).padStart(2, "0")} s` : `${r} s`;
}
