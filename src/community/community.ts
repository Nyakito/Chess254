import { useSyncExternalStore } from "react";
import { db } from "../db";
import { ChessComError, getJson, type Fetcher, type Sleeper } from "../sync/chesscom";

/**
 * Community leaderboard, with no server: the members of the Chess +254 club on chess.com,
 * ranked by their public ratings. Only public usernames are fetched.
 * While chess.com won't list the club's members, the screen says "Coming soon" and the app
 * checks again once a day.
 */

export const CLUB = "chess-254";
export const CLUB_URL = `https://www.chess.com/club/${CLUB}`;
export const CATEGORIES = ["rapid", "blitz", "bullet", "daily"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Member {
  username: string; // lowercased
  ratings: Partial<Record<Category, number>>;
  /** Games in each category, so a rating from one game can be told apart. */
  games: Partial<Record<Category, number>>;
  fetchedAt: number;
  missing?: boolean; // the account no longer exists
}

export interface ClubInfo {
  name: string;
  members: number;
  icon?: string;
}

export interface CommunityState {
  club: ClubInfo | null;
  usernames: string[];
  members: Record<string, Member>;
  /** chess.com refuses to list the club's members: show "Coming soon". */
  hidden: boolean;
  loading: boolean;
  progress: { done: number; total: number } | null;
  /** Any other failure, such as no internet. */
  error: string | null;
  updatedAt: number | null;
}

export const COMMUNITY_KEY = "community";
const DAY = 86_400_000;
const PUB = "https://api.chess.com/pub";

interface Saved {
  club: ClubInfo | null;
  clubMembers: string[];
  members: Record<string, Member>;
  hidden: boolean;
  updatedAt: number | null;
}

const blank = (): Saved => ({ club: null, clubMembers: [], members: {}, hidden: false, updatedAt: null });

export async function fetchClub(slug: string, f: Fetcher, s: Sleeper): Promise<ClubInfo> {
  const r = await getJson<{ name: string; members_count: number; icon?: string }>(`${PUB}/club/${slug}`, f, s);
  return { name: r.name, members: r.members_count, icon: r.icon };
}

/** chess.com refused (403 or 404, which it has used in turn for the same club), as opposed to no internet. */
const refused = (e: unknown) => e instanceof ChessComError && (e.kind === "not-found" || (e.kind === "server" && /\(40[34]\)/.test(e.message)));

/** Usernames, or null when chess.com refuses to share the list. */
export async function fetchClubMembers(slug: string, f: Fetcher, s: Sleeper): Promise<string[] | null> {
  try {
    const r = await getJson<Record<string, { username: string }[]>>(`${PUB}/club/${slug}/members`, f, s);
    const list = [...new Set(Object.values(r).flat().filter((m) => m?.username).map((m) => m.username.toLowerCase()))].sort();
    return list.length ? list : null;
  } catch (e) {
    if (refused(e)) return null;
    throw e;
  }
}

export async function fetchMember(username: string, f: Fetcher, s: Sleeper, now = Date.now()): Promise<Member> {
  try {
    const r = await getJson<Record<string, { last?: { rating: number }; record?: { win: number; loss: number; draw: number } }>>(
      `${PUB}/player/${encodeURIComponent(username)}/stats`, f, s);
    const ratings: Member["ratings"] = {}, games: Member["games"] = {};
    for (const c of CATEGORIES) {
      const e = r[`chess_${c}`];
      if (e?.last?.rating) {
        ratings[c] = e.last.rating;
        games[c] = (e.record?.win ?? 0) + (e.record?.loss ?? 0) + (e.record?.draw ?? 0);
      }
    }
    return { username, ratings, games, fetchedAt: now };
  } catch (e) {
    if (e instanceof ChessComError && e.kind === "not-found") return { username, ratings: {}, games: {}, fetchedAt: now, missing: true };
    throw e;
  }
}

/** Ranked list for one category, highest first. Players with no rating there are left out. */
export function leaderboard(members: Member[], cat: Category): (Member & { rating: number; rank: number })[] {
  return members
    .filter((m) => !m.missing && m.ratings[cat])
    .map((m) => ({ ...m, rating: m.ratings[cat]! }))
    .sort((a, b) => b.rating - a.rating || a.username.localeCompare(b.username))
    .map((m, i) => ({ ...m, rank: i + 1 }));
}

class Community {
  private saved: Saved | null = null;
  private state: CommunityState = { club: null, usernames: [], members: {}, hidden: false, loading: false, progress: null, error: null, updatedAt: null };
  private listeners = new Set<() => void>();
  private running = false;
  /** Asked for while one was running: run again when it ends. */
  private again: boolean | null = null;
  fetcher: Fetcher = (u, i) => fetch(u, i);
  sleep: Sleeper = (ms) => new Promise((r) => setTimeout(r, ms));

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  get = () => this.state;

  private async load(): Promise<Saved> {
    if (!this.saved) this.saved = { ...blank(), ...((await db.kv.get(COMMUNITY_KEY))?.value as Partial<Saved> | undefined) };
    return this.saved;
  }
  private async save(p: Partial<Saved>) {
    this.saved = { ...(await this.load()), ...p };
    await db.kv.put({ key: COMMUNITY_KEY, value: this.saved });
    this.publish();
  }
  private publish(extra: Partial<CommunityState> = {}) {
    const s = this.saved!;
    this.state = { ...this.state, club: s.club, usernames: s.clubMembers, members: s.members, hidden: s.hidden, updatedAt: s.updatedAt, ...extra };
    this.listeners.forEach((l) => l());
  }

  /**
   * Fetch the club once a day, then every member not checked in the last day, one request at a
   * time (chess.com refuses parallel requests).
   */
  async refresh(force = false) {
    if (this.running) {
      this.again = force || !!this.again;
      return;
    }
    this.running = true;
    const s = await this.load();
    this.publish({ loading: true, error: null });
    let error: string | null = null;
    try {
      if (force || !s.updatedAt || Date.now() - s.updatedAt > DAY) {
        let club: ClubInfo | null = null;
        try {
          club = await fetchClub(CLUB, this.fetcher, this.sleep);
        } catch (e) {
          if (!refused(e)) throw e;
        }
        const list = club ? await fetchClubMembers(CLUB, this.fetcher, this.sleep) : null;
        await this.save({ club, clubMembers: list ?? [], hidden: list === null, updatedAt: Date.now() });
      }
      const stale = this.saved!.clubMembers.filter((u) => force || !s.members[u] || Date.now() - s.members[u].fetchedAt > DAY);
      let done = 0;
      this.publish({ progress: { done, total: stale.length } });
      for (const u of stale) {
        const m = await fetchMember(u, this.fetcher, this.sleep);
        this.saved!.members = { ...this.saved!.members, [u]: m };
        done++;
        // Save every few players, so a closed app keeps what it fetched.
        if (done % 10 === 0 || done === stale.length) await this.save({});
        this.publish({ progress: { done, total: stale.length } });
      }
    } catch (e) {
      error = e instanceof Error ? e.message : "Couldn't load the community.";
    } finally {
      this.running = false;
      this.publish({ loading: false, progress: null, error });
      const next = this.again;
      this.again = null;
      if (next !== null) void this.refresh(next);
    }
  }

  async init() {
    await this.load();
    this.publish();
  }
}

export const community = new Community();

export function useCommunity(): CommunityState {
  return useSyncExternalStore(community.subscribe, community.get);
}
