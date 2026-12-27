import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { db, type GameRecord } from "../db";
import { parseGame } from "../lib/pgn";
import { refreshReview } from "../review/analyse";
import { loadOpenings, type OpeningIndex } from "../review/openings";
import { REVIEW_SETTINGS } from "../review/settings";
import type { StoredReview } from "../review/types";
import type { ReviewedGame } from "./patterns";

export interface InsightsData {
  username: string | null;
  /** My games: synced for the connected username, plus pasted ones. */
  games: GameRecord[];
  reviews: Map<string, StoredReview>;
  reviewed: ReviewedGame[];
}

/** Everything the insight screens need, kept up to date as games sync and reviews finish. */
export function useInsightsData(): InsightsData | undefined {
  // null when no username is connected, so it can be told apart from "still loading".
  const sync = useLiveQuery(async () => (await db.sync.get("sync")) ?? null, []);
  const games = useLiveQuery(() => db.games.orderBy("endTime").reverse().toArray(), []);
  const stored = useLiveQuery(() => db.reviews.toArray(), []);
  const [openings, setOpenings] = useState<OpeningIndex | null | undefined>(undefined);
  useEffect(() => {
    loadOpenings().then(setOpenings, () => setOpenings(null));
  }, []);

  const data = useMemo(() => {
    if (games === undefined || stored === undefined || sync === undefined) return undefined;
    const owner = sync?.username.toLowerCase();
    const mine = games.filter((g) => g.source === "paste" || g.owner === owner);
    const byId = new Map(mine.map((g) => [g.id, g]));
    const reviews = new Map<string, StoredReview>();
    const reviewed: ReviewedGame[] = [];
    const stale: StoredReview[] = [];
    for (const r0 of stored) {
      const game = byId.get(r0.gameId);
      if (!game) continue;
      try {
        const parsed = parseGame(game.pgn);
        // Labels from an older settings file are recomputed from the stored engine results.
        // Until the openings data has loaded (it's only needed for Book), old labels are used as they are.
        const r = r0.settingsVersion === REVIEW_SETTINGS.version || openings === undefined ? r0 : refreshReview(r0, parsed, openings);
        if (r !== r0) stale.push(r);
        reviews.set(r.gameId, r);
        reviewed.push({ game, parsed, review: r });
      } catch {
        // An unreadable PGN is left out of the insights.
      }
    }
    return { data: { username: sync?.username ?? null, games: mine, reviews, reviewed }, stale };
  }, [games, stored, sync, openings]);

  useEffect(() => {
    if (data?.stale.length) void db.reviews.bulkPut(data.stale);
  }, [data]);

  return data?.data;
}
