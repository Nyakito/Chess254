import { useSyncExternalStore } from "react";
import { db } from "../db";
import { ChessComError, getJson, type Fetcher, type Sleeper } from "../sync/chesscom";

/**
 * Community leaderboard, with no server: the members of a chess.com club, plus players added on
 * this device, ranked by their public chess.com ratings. Only public usernames are fetched.
 */

export const DEFAULT_CLUB = "chess-254";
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
  slug: string;
  name: string;
  members: number;
  icon?: string;
}

export interface CommunityState {
  club: ClubInfo | null;
  /** Usernames from the club (when chess.com shares the list) and added by hand. */
  usernames: string[];
  added: string[];
  members: Record<string, Member>;
  loading: boolean;
  progress: { done: number; total: number } | null;
  error: string | null;
  updatedAt: number | null;
}

const KEY = "community";
const DAY = 86_400_000;
const PUB = "https://api.chess.com/pub";

interface Saved {
  clubSlug: string;
  club: ClubInfo | null;
  clubMembers: string[];
  added: string[];
  members: Record<string, Member>;
  updatedAt: number | null;
  /** Why the club's members couldn't be listed, kept until the club is fetched again. */
  clubError?: string | null;
}

const blank = (): Saved => ({ clubSlug: DEFAULT_CLUB, club: null, clubMembers: [], added: [], members: {}, updatedAt: null });

/** "https://www.chess.com/club/chess-254" or "chess-254" → "chess-254". */
export function clubSlugFrom(input: string): string {
  const t = input.trim().toLowerCase();
  const m = /chess\.com\/club\/([^/?#\s]+)/.exec(t);
  return (m ? m[1] : t).replace(/[^a-z0-9-]/g, "");
}

export async function fetchClub(slug: string, f: Fetcher, s: Sleeper): Promise<ClubInfo> {
  const r = await getJson<{ name: string; members_count: number; icon?: string }>(`${PUB}/club/${slug}`, f, s);
  return { slug, name: r.name, members: r.members_count, icon: r.icon };
}

export async function fetchClubMembers(slug: string, f: Fetcher, s: Sleeper): Promise<string[]> {
  const r = await getJson<Record<string, { username: string }[]>>(`${PUB}/club/${slug}/members`, f, s);
  return [...new Set(Object.values(r).flat().map((m) => m.username.toLowerCase()))].sort();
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
  private state: CommunityState = { club: null, usernames: [], added: [], members: {}, loading: false, progress: null, error: null, updatedAt: null };
  private listeners = new Set<() => void>();
  private running = false;
  /** Asked for while one was running: run again when it ends. */
  private again: { force: boolean; me?: string } | null = null;
  private me?: string;
  fetcher: Fetcher = (u, i) => fetch(u, i);
  sleep: Sleeper = (ms) => new Promise((r) => setTimeout(r, ms));

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  get = () => this.state;

  private async load(): Promise<Saved> {
    if (!this.saved) this.saved = { ...blank(), ...((await db.kv.get(KEY))?.value as Partial<Saved> | undefined) };
    return this.saved;
  }
  private async save(p: Partial<Saved>) {
    this.saved = { ...(await this.load()), ...p };
    await db.kv.put({ key: KEY, value: this.saved });
    this.publish();
  }
  private publish(extra: Partial<CommunityState> = {}) {
    const s = this.saved!;
    this.state = {
      ...this.state,
      club: s.club,
      added: s.added,
      usernames: [...new Set([...s.clubMembers, ...s.added])],
      members: s.members,
      updatedAt: s.updatedAt,
      ...extra,
    };
    this.listeners.forEach((l) => l());
  }

  async clubSlug() {
    return (await this.load()).clubSlug;
  }

  async setClub(input: string) {
    const slug = clubSlugFrom(input) || DEFAULT_CLUB;
    await this.save({ clubSlug: slug, club: null, clubMembers: [], updatedAt: null });
    await this.refresh(true);
  }

  async add(username: string) {
    const u = username.trim().toLowerCase();
    if (!u) return;
    const s = await this.load();
    await this.save({ added: [...new Set([...s.added, u])] });
    await this.refresh();
  }

  async remove(username: string) {
    const s = await this.load();
    await this.save({ added: s.added.filter((x) => x !== username) });
  }

  /**
   * Fetch the club and anyone not checked in the last day, one request at a time (chess.com
   * refuses parallel requests). `me` is always included.
   */
  async refresh(force = false, me?: string) {
    if (me) this.me = me.toLowerCase();
    if (this.running) {
      this.again = { force: force || !!this.again?.force, me };
      return;
    }
    this.running = true;
    me = this.me;
    const s = await this.load();
    this.publish({ loading: true, error: null });
    let error: string | null = null;
    let clubError = s.clubError ?? null;
    try {
      let { club, clubMembers } = s;
      if (force || !club || !s.updatedAt || Date.now() - s.updatedAt > DAY) {
        clubError = null;
        try {
          club = await fetchClub(s.clubSlug, this.fetcher, this.sleep);
          try {
            clubMembers = await fetchClubMembers(s.clubSlug, this.fetcher, this.sleep);
          } catch (e) {
            // chess.com sometimes refuses to list a club's members.
            clubError = `chess.com isn't sharing the member list of “${club.name}” right now${e instanceof Error && /\(403\)/.test(e.message) ? " (it answered 403)" : ""}. Add players by username below, or try another club in Settings.`;
          }
        } catch (e) {
          clubError = e instanceof ChessComError && e.kind === "not-found"
            ? `No chess.com club called “${s.clubSlug}”. Check the club link in Settings.`
            : e instanceof Error ? e.message : "Couldn't load the club.";
        }
        await this.save({ club, clubMembers, clubError, updatedAt: Date.now() });
      }
      const everyone = [...new Set([...clubMembers, ...s.added, ...(me ? [me.toLowerCase()] : [])])];
      const stale = everyone.filter((u) => force || !s.members[u] || Date.now() - s.members[u].fetchedAt > DAY);
      let done = 0;
      this.publish({ progress: { done, total: stale.length }, error: clubError });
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
      this.publish({ loading: false, progress: null, error: error ?? clubError });
      const next = this.again;
      this.again = null;
      if (next) void this.refresh(next.force, next.me);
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
