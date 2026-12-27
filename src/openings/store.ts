import { createEmptyCard, fsrs, Rating, type Grade } from "ts-fsrs";
import { db, type Color, type GameRecord, type OpeningCard } from "../db";
import { parseGame } from "../lib/pgn";
import { bookExit, bookInfo, type OpeningIndex } from "../review/openings";
import { noteActivity } from "../progress/activity";

const scheduler = fsrs();

/** Grade a run through a line: no slips is Good, one is Hard, more is Again. */
export function gradeFor(mistakes: number): Grade {
  return mistakes === 0 ? Rating.Good : mistakes === 1 ? Rating.Hard : Rating.Again;
}

export async function recordLine(id: string, line: { moves: string; side: Color; name: string }, mistakes: number, now = new Date()) {
  const old = await db.openingCards.get(id);
  const rating = gradeFor(mistakes);
  const card = scheduler.next(old?.card ?? createEmptyCard(now), now, rating).card;
  const rec: OpeningCard = {
    id, ...line, card, due: new Date(card.due).getTime(),
    reps: (old?.reps ?? 0) + 1,
    lapses: (old?.lapses ?? 0) + (rating === Rating.Again ? 1 : 0),
  };
  await db.openingCards.put(rec);
  void noteActivity(now.getTime());
  return rec;
}

/**
 * Games synced before the book exit was stored get it now, a few at a time so the screen stays
 * smooth. A game whose PGN can't be read gets an empty exit, so it isn't tried again.
 */
export async function backfillBook(games: GameRecord[], index: OpeningIndex, signal?: { cancelled: boolean }) {
  const todo = games.filter((g) => !g.book);
  for (let i = 0; i < todo.length && !signal?.cancelled; i += 20) {
    const batch = todo.slice(i, i + 20);
    await db.transaction("rw", db.games, async () => {
      for (const g of batch) {
        try {
          const parsed = parseGame(g.pgn);
          const info = bookInfo(index, parsed.plies.map((p) => p.fenAfter));
          await db.games.update(g.id, {
            book: bookExit(index, parsed.plies),
            eco: g.eco ?? info.opening?.eco,
            opening: g.opening ?? info.opening?.name,
          });
        } catch {
          await db.games.update(g.id, { book: { plies: 0 } });
        }
      }
    });
    await new Promise((r) => setTimeout(r, 0));
  }
}
