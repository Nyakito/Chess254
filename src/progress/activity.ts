import { db } from "../db";
import { LESSONS_PASSED_KEY } from "../lessons/endgame";
import { PUZZLE_RATING_KEY, type PuzzleRating } from "../puzzles/rating";

/**
 * Days I practised, for the daily streak, as local dates ("2026-12-28"). Anything I do myself
 * counts: a puzzle, a drill, an opening line, a lesson, or opening a review. A review the
 * background queue runs alone doesn't.
 *
 * The log started in v0.7.0. Older days are filled in once from the timestamps that were
 * already kept, so the first streak may come out a little short.
 */
export const ACTIVITY_KEY = "activityDays";
const BACKFILL_KEY = "activityBackfilled";
const MAX_DAYS = 400;

export function dayKey(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The day before a "YYYY-MM-DD" date, by the calendar, so clock changes can't skip a day. */
function dayBefore(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d - 1, 12).getTime());
}

async function addDays(keys: string[]) {
  await db.transaction("rw", db.kv, async () => {
    const have = new Set(((await db.kv.get(ACTIVITY_KEY))?.value as string[] | undefined) ?? []);
    const before = have.size;
    for (const k of keys) have.add(k);
    if (have.size === before) return;
    await db.kv.put({ key: ACTIVITY_KEY, value: [...have].sort().slice(-MAX_DAYS) });
  });
}

let noted: string | null = null;
/** Mark today as a practice day. Cheap to call often: it writes once a day. */
export async function noteActivity(t = Date.now()) {
  const k = dayKey(t);
  if (noted === k) return;
  noted = k;
  await addDays([k]);
}

/** Fill in days from before the log existed, once. */
export async function backfillActivity() {
  if ((await db.kv.get(BACKFILL_KEY))?.value) return;
  const keys: string[] = [];
  for (const a of await db.puzzleLog.toArray()) keys.push(dayKey(a.t));
  for (const c of await db.openingCards.toArray()) {
    const last = c.card.last_review;
    if (last) keys.push(dayKey(new Date(last).getTime()));
  }
  const rating = (await db.kv.get(PUZZLE_RATING_KEY))?.value as PuzzleRating | undefined;
  for (const [day] of rating?.history ?? []) keys.push(dayKey(day));
  const passed = ((await db.kv.get(LESSONS_PASSED_KEY))?.value as Record<string, number> | undefined) ?? {};
  for (const t of Object.values(passed)) keys.push(dayKey(t));
  await addDays(keys);
  await db.kv.put({ key: BACKFILL_KEY, value: true });
}

export interface Streak {
  /** Days in a row up to today, or up to yesterday while today is still open. */
  current: number;
  best: number;
  today: boolean;
  /** The last 7 days, oldest first, for the week strip. */
  week: { key: string; active: boolean }[];
}

export function streakOf(days: string[], now = Date.now()): Streak {
  const set = new Set(days);
  const today = dayKey(now);
  let k = set.has(today) ? today : dayBefore(today);
  let current = 0;
  while (set.has(k)) { current++; k = dayBefore(k); }

  let best = 0, run = 0, prev: string | null = null;
  for (const d of [...set].sort()) {
    run = prev && dayBefore(d) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const week: Streak["week"] = [];
  let w = today;
  for (let i = 0; i < 7; i++) { week.unshift({ key: w, active: set.has(w) }); w = dayBefore(w); }
  return { current, best, today: set.has(today), week };
}
