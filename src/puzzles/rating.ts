/**
 * My puzzle rating: Elo against each puzzle's Lichess rating. It moves fast for the first 20
 * puzzles, so it finds my level quickly, then settles.
 */
export interface PuzzleRating {
  rating: number;
  games: number;
  /** One point per day, the rating at the end of that day: [day start ms, rating]. */
  history: [number, number][];
}

export const PUZZLE_RATING_KEY = "puzzleRating";
export const START_RATING = 1500;

export const newRating = (): PuzzleRating => ({ rating: START_RATING, games: 0, history: [] });

/** Chance of solving, by Elo. */
export const expected = (mine: number, puzzle: number) => 1 / (1 + 10 ** ((puzzle - mine) / 400));

export function kFactor(games: number) {
  return games < 10 ? 60 : games < 20 ? 40 : 20;
}

function dayStart(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** The rating after one rated puzzle, and how much it moved. */
export function ratePuzzle(r: PuzzleRating, puzzleRating: number, solved: boolean, now = Date.now()): { next: PuzzleRating; change: number } {
  const change = Math.round(kFactor(r.games) * ((solved ? 1 : 0) - expected(r.rating, puzzleRating)));
  const rating = Math.max(100, Math.min(3500, r.rating + change));
  const day = dayStart(now);
  const history = r.history.slice();
  if (history.length && history[history.length - 1][0] === day) history[history.length - 1] = [day, rating];
  else history.push([day, rating]);
  return { next: { rating, games: r.games + 1, history: history.slice(-365) }, change: rating - r.rating };
}

/** Rush: the target rating for the n-th puzzle (from 0), starting easy and getting harder. */
export function rushTarget(n: number) {
  return Math.round(600 + n * 60 + Math.max(0, n - 10) * 40);
}
