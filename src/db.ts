import Dexie, { type EntityTable } from "dexie";

export type TimeClass = "bullet" | "blitz" | "rapid" | "daily" | "unknown";
export type Color = "w" | "b";

export interface Side {
  username: string;
  rating?: number;
  /** chess.com result code: win, checkmated, resigned, timeout, agreed, stalemate, ... */
  result?: string;
}

export interface GameRecord {
  /** chess.com uuid, else its url; pasted games use "paste:" + a hash of the PGN. */
  id: string;
  source: "chesscom" | "paste";
  url?: string;
  pgn: string;
  /** End of the game, ms since epoch (chess.com end_time). Pasted games: when they were added. */
  endTime: number;
  timeClass: TimeClass;
  timeControl: string;
  rated: boolean;
  white: Side;
  black: Side;
  /** Which side the user played. */
  userColor: Color;
  /** Lowercased chess.com username this game was synced for, so it can be removed on change. */
  owner: string;
  eco?: string;
  opening?: string;
  /** Where the game left the openings book. Filled at sync, or later for older records. */
  book?: import("./review/openings").BookExit;
  isNew: boolean;
  addedAt: number;
}

export interface SyncState {
  key: "sync";
  username: string; // as chess.com spells it
  lastSuccess?: number;
  lastAttempt?: number;
  lastError?: string;
  /** Oldest archive month loaded, "YYYY/MM". */
  oldestMonth?: string;
  /** Every archive month, oldest first, as of the last sync. */
  archives?: string[];
}

export interface KV {
  key: string;
  value: unknown;
}

/** A practice puzzle made from one of my slips, scheduled with spaced repetition (ts-fsrs). */
export interface Drill {
  id: string; // the slip id, gameId:ply
  /** Serialised ts-fsrs card. */
  card: import("ts-fsrs").Card;
  due: number;
  solved: number;
  failed: number;
}

/** My latest try at a Lichess puzzle. */
export interface PuzzleAttempt {
  id: string; // the Lichess puzzle id
  t: number;
  solved: boolean;
  /** The puzzle's rating. */
  rating: number;
  mode: "rated" | "theme" | "rush";
  theme?: string;
  /** The puzzle's themes, saved from v0.7.0 on, for the weakest themes. */
  themes?: string[];
  /** How much my puzzle rating moved, for rated tries. */
  change?: number;
}

/** An opening line I'm learning, scheduled with spaced repetition (ts-fsrs). */
export interface OpeningCard {
  /** A course line ("italian:0") or a browsed one ("line:" + its SAN moves). */
  id: string;
  card: import("ts-fsrs").Card;
  due: number;
  /** The moves and side, so a browsed line can be drilled again without looking it up. */
  moves: string;
  side: Color;
  name: string;
  reps: number;
  lapses: number;
}

export class Chess254DB extends Dexie {
  games!: EntityTable<GameRecord, "id">;
  sync!: EntityTable<SyncState, "key">;
  kv!: EntityTable<KV, "key">;
  reviews!: EntityTable<import("./review/types").StoredReview, "gameId">;
  drills!: EntityTable<Drill, "id">;
  puzzleLog!: EntityTable<PuzzleAttempt, "id">;
  openingCards!: EntityTable<OpeningCard, "id">;

  constructor(name = "chess254") {
    super(name);
    this.version(1).stores({
      games: "id, endTime, owner, source",
      sync: "key",
      kv: "key",
      reviews: "gameId",
    });
    // Never edit an earlier version: installed apps upgrade from it.
    this.version(2).stores({ drills: "id, due" });
    this.version(3).stores({ puzzleLog: "id, t" });
    this.version(4).stores({ openingCards: "id, due" });
  }
}

export const db = new Chess254DB();
