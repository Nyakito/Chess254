/** chess.com's public API (https://www.chess.com/news/view/published-data-api). Read-only, no login. */

export interface ChessComPlayer {
  username: string;
  name?: string;
  avatar?: string;
  title?: string;
  country?: string;
  joined?: number;
  url?: string;
}

export interface ChessComGame {
  url: string;
  uuid?: string;
  pgn?: string;
  end_time: number; // seconds
  time_control: string;
  time_class: string;
  rules: string;
  rated: boolean;
  white: { username: string; rating?: number; result?: string };
  black: { username: string; rating?: number; result?: string };
}

export class ChessComError extends Error {
  constructor(message: string, readonly kind: "not-found" | "network" | "rate-limit" | "server") {
    super(message);
  }
}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
export type Sleeper = (ms: number) => Promise<void>;

const API = "https://api.chess.com/pub/player";

/**
 * GET a chess.com URL. `cache: "no-cache"` lets the browser revalidate with the ETag, so an
 * unchanged month costs a 304 instead of a full download. 429s are retried, waiting longer each time.
 */
export async function getJson<T>(url: string, fetcher: Fetcher, sleep: Sleeper, tries = 4): Promise<T> {
  let wait = 2000;
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetcher(url, { cache: "no-cache" });
    } catch {
      throw new ChessComError("Couldn't reach chess.com. Check your internet connection.", "network");
    }
    if (res.status === 429 && attempt < tries) {
      const retryAfter = Number(res.headers.get("Retry-After"));
      await sleep(retryAfter > 0 ? retryAfter * 1000 : wait);
      wait *= 2;
      continue;
    }
    if (res.status === 404) throw new ChessComError("No chess.com player with that username.", "not-found");
    if (res.status === 429) throw new ChessComError("chess.com is limiting requests. Try again in a few minutes.", "rate-limit");
    if (!res.ok) throw new ChessComError(`chess.com answered with an error (${res.status}). Try again later.`, "server");
    return (await res.json()) as T;
  }
}

export function fetchPlayer(username: string, fetcher: Fetcher, sleep: Sleeper): Promise<ChessComPlayer> {
  return getJson<ChessComPlayer>(`${API}/${encodeURIComponent(username.trim().toLowerCase())}`, fetcher, sleep);
}

/** Archive months, oldest first, as "YYYY/MM". */
export async function fetchArchives(username: string, fetcher: Fetcher, sleep: Sleeper): Promise<string[]> {
  const r = await getJson<{ archives: string[] }>(`${API}/${encodeURIComponent(username.toLowerCase())}/games/archives`, fetcher, sleep);
  return r.archives.map((u) => u.split("/games/")[1]).filter((m) => /^\d{4}\/\d{2}$/.test(m)).sort();
}

export async function fetchMonth(username: string, month: string, fetcher: Fetcher, sleep: Sleeper): Promise<ChessComGame[]> {
  const r = await getJson<{ games: ChessComGame[] }>(`${API}/${encodeURIComponent(username.toLowerCase())}/games/${month}`, fetcher, sleep);
  return r.games ?? [];
}

/** "YYYY/MM" of a timestamp, in UTC like chess.com's archives. */
export function monthOf(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
