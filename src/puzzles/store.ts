import { db, type PuzzleAttempt } from "../db";
import { newRating, PUZZLE_RATING_KEY, ratePuzzle, type PuzzleRating } from "./rating";
import { noteActivity } from "../progress/activity";

export const RUSH_KEY = "puzzleRush";
export type RushBests = Record<string, number>;

export async function getPuzzleRating(): Promise<PuzzleRating> {
  return ((await db.kv.get(PUZZLE_RATING_KEY))?.value as PuzzleRating | undefined) ?? newRating();
}

/** Ids of every puzzle tried, so they aren't shown again soon. */
export async function seenPuzzles(): Promise<Set<string>> {
  return new Set((await db.puzzleLog.toCollection().primaryKeys()) as string[]);
}

/**
 * Save a try. Rated and theme puzzles move my rating, once per puzzle: a puzzle seen before
 * (shown again when every nearby one is done) is not rated twice.
 */
export async function recordAttempt(a: Omit<PuzzleAttempt, "change">): Promise<number | undefined> {
  const change = await db.transaction("rw", db.kv, db.puzzleLog, async () => {
    const before = await db.puzzleLog.get(a.id);
    let change: number | undefined;
    if (a.mode !== "rush" && !before) {
      const r = await getPuzzleRating();
      const out = ratePuzzle(r, a.rating, a.solved, a.t);
      await db.kv.put({ key: PUZZLE_RATING_KEY, value: out.next });
      change = out.change;
    }
    await db.puzzleLog.put({ ...a, change });
    return change;
  });
  // After the transaction, so the streak's write isn't tied to it.
  void noteActivity(a.t);
  return change;
}

/** Save a Rush score; true when it beats the best for that length. */
export async function saveRush(minutes: number, score: number): Promise<boolean> {
  return db.transaction("rw", db.kv, async () => {
    const bests = ((await db.kv.get(RUSH_KEY))?.value as RushBests | undefined) ?? {};
    const best = bests[minutes] ?? 0;
    if (score <= best) return false;
    await db.kv.put({ key: RUSH_KEY, value: { ...bests, [minutes]: score } });
    return true;
  });
}
