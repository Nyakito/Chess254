import { db, type PuzzleAttempt } from "../db";
import { loadBand, THEME_GROUPS, type PuzzleMeta } from "../puzzles/puzzles";
import { expected, START_RATING } from "../puzzles/rating";

/**
 * Only themes offered under "By theme" can be practised, so only those are ranked. The broad
 * phases are left out: nearly every puzzle has one, so they'd just echo the real weakness.
 */
const BROAD = new Set(["opening", "middlegame", "endgame"]);
const RANKED = new Set(THEME_GROUPS.flatMap((g) => g.themes).filter((t) => !BROAD.has(t)));
export const MIN_ATTEMPTS = 5;

export interface ThemeScore {
  theme: string;
  attempts: number;
  solved: number;
  /** Average of (solved − expected chance), so harder puzzles count fairly: below 0 is worse than my level. */
  score: number;
}

/** My rating on a day, from the end-of-day history, for the expected chance of solving. */
function ratingAt(history: [number, number][], t: number): number {
  let r = history[0]?.[1] ?? START_RATING;
  for (const [day, rating] of history) {
    if (day > t) break;
    r = rating;
  }
  return r;
}

/**
 * Themes ranked from weakest. Rush is left out: it gets harder until I fail, so its misses
 * say little about a theme. A theme needs MIN_ATTEMPTS tries before it's ranked, and only
 * themes where I do worse than my rating predicts are weak.
 */
export function rankThemes(attempts: PuzzleAttempt[], history: [number, number][]): ThemeScore[] {
  const by = new Map<string, { n: number; solved: number; sum: number }>();
  for (const a of attempts) {
    if (a.mode === "rush" || !a.themes) continue;
    const gap = (a.solved ? 1 : 0) - expected(ratingAt(history, a.t), a.rating);
    for (const t of a.themes) {
      if (!RANKED.has(t)) continue;
      const s = by.get(t) ?? { n: 0, solved: 0, sum: 0 };
      s.n++; s.solved += a.solved ? 1 : 0; s.sum += gap;
      by.set(t, s);
    }
  }
  return [...by.entries()]
    .filter(([, s]) => s.n >= MIN_ATTEMPTS)
    .map(([theme, s]) => ({ theme, attempts: s.n, solved: s.solved, score: s.sum / s.n }))
    .filter((t) => t.score < 0)
    .sort((a, b) => a.score - b.score || b.attempts - a.attempts);
}

/**
 * Attempts saved before v0.7.0 have no themes. Look them up in the puzzle file for their
 * rating band, once. Offline, it simply tries again next time.
 */
export async function fillMissingThemes(meta: PuzzleMeta): Promise<void> {
  const missing = (await db.puzzleLog.toArray()).filter((a) => !a.themes);
  if (!missing.length) return;
  const bands = new Map<number, PuzzleAttempt[]>();
  for (const a of missing) {
    const from = Math.floor(a.rating / meta.step) * meta.step;
    if (!meta.bands.some((b) => b.from === from)) continue;
    bands.set(from, [...(bands.get(from) ?? []), a]);
  }
  for (const [from, list] of bands) {
    let byId: Map<string, string[]>;
    try {
      byId = new Map((await loadBand(meta, from)).map((p) => [p.id, p.themes]));
    } catch {
      continue;
    }
    // Not found (the puzzle set changed): an empty list, so it isn't looked up again.
    await db.puzzleLog.bulkPut(list.map((a) => ({ ...a, themes: byId.get(a.id) ?? [] })));
  }
}
