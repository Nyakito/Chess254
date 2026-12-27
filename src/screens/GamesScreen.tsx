import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type GameRecord } from "../db";
import { formatDate, formatTimeControl, outcome, timeAgo } from "../lib/format";
import { navigate } from "../lib/router";
import { loadOlderGames, syncNow, useSyncStatus } from "../sync/useSync";

/** Synced games, newest first. New games appear by themselves; tapping one reviews it. */
export function GamesScreen() {
  const sync = useLiveQuery(() => db.sync.get("sync"), []);
  const games = useLiveQuery(() => db.games.orderBy("endTime").reverse().toArray(), []);
  const reviewed = useLiveQuery(async () => new Set(await db.reviews.toCollection().primaryKeys()), []);
  const status = useSyncStatus();
  const [, tick] = useState(0);
  const [olderDone, setOlderDone] = useState(false);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const [filter, setFilterState] = useState<Filter>(loadFilter);
  const setFilter = (f: Partial<Filter>) => setFilterState((cur) => saveFilter({ ...cur, ...f }));

  const mine = useMemo(
    () => (games ?? []).filter((g) => g.source === "paste" || g.owner === sync?.username.toLowerCase()),
    [games, sync],
  );
  // Only offer the choices that exist in these games.
  const types = useMemo(() => TYPES.filter((t) => mine.some((g) => typeOf(g) === t)), [mine]);
  const months = useMemo(() => [...new Set(mine.map((g) => monthKey(g.endTime)))].sort().reverse(), [mine]);
  const shown = useMemo(() => {
    const list = mine.filter((g) =>
      (filter.type === "all" || typeOf(g) === filter.type) &&
      (filter.result === "all" || resultOf(g) === filter.result) &&
      (filter.month === "all" || monthKey(g.endTime) === filter.month));
    return filter.order === "oldest" ? list.reverse() : list;
  }, [mine, filter]);
  const groups = useMemo(() => {
    const out: { month: string; games: GameRecord[] }[] = [];
    for (const g of shown) {
      const m = monthKey(g.endTime);
      if (out.at(-1)?.month !== m) out.push({ month: m, games: [] });
      out.at(-1)!.games.push(g);
    }
    return out;
  }, [shown]);
  const filtered = filter.type !== "all" || filter.result !== "all" || filter.month !== "all";

  if (sync === undefined && games === undefined) return <div className="center muted"><span className="spinner" /></div>;

  return (
    <section className="games">
      <div className="games-head">
        <div>
          <h2>My games</h2>
          <p className="muted small" data-testid="sync-status">
            {status.busy ? <><span className="spinner small" /> Checking for new games…</>
              : sync?.lastSuccess ? `Updated ${timeAgo(sync.lastSuccess)}` : sync ? "Not synced yet" : "Not connected"}
          </p>
        </div>
        <button onClick={() => void syncNow()} disabled={status.busy} aria-label="Check for new games">↻</button>
      </div>
      {status.error && <p className="notice error" role="alert">{status.error} Your saved games are still here.</p>}

      {mine.length === 0 && !status.busy && (
        <div className="panel empty">
          <p>No games yet.</p>
          <p className="muted small">Finished games from the last 3 months appear here. Live games in progress don't.</p>
        </div>
      )}

      {mine.length > 0 && (
        <div className="filters" role="group" aria-label="Filter games">
          <div className="chips" role="radiogroup" aria-label="Game type">
            {(["all", ...types] as const).map((t) => (
              <button key={t} role="radio" aria-checked={filter.type === t} className={`chip${filter.type === t ? " on" : ""}`}
                onClick={() => setFilter({ type: t })}>{t === "all" ? "All games" : TYPE_NAMES[t]}</button>
            ))}
          </div>
          <div className="chips" role="radiogroup" aria-label="Result">
            {RESULTS.map((r) => (
              <button key={r} role="radio" aria-checked={filter.result === r} className={`chip result-${r}${filter.result === r ? " on" : ""}`}
                onClick={() => setFilter({ result: r })}>{RESULT_NAMES[r]}</button>
            ))}
          </div>
          <div className="filter-row">
            <select aria-label="Month" value={months.includes(filter.month) ? filter.month : "all"} onChange={(e) => setFilter({ month: e.target.value })}>
              <option value="all">All months</option>
              {months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
            </select>
            <select aria-label="Order" value={filter.order} onChange={(e) => setFilter({ order: e.target.value as Filter["order"] })}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
          <p className="muted small" data-testid="game-count">
            {filtered ? `${shown.length} of ${mine.length} games` : `${mine.length} game${mine.length === 1 ? "" : "s"}`}
            {filtered && <button className="link clear" onClick={() => setFilter({ type: "all", result: "all", month: "all" })}>Clear filters</button>}
          </p>
        </div>
      )}

      {filtered && shown.length === 0 && <div className="panel empty"><p>No games match these filters.</p></div>}

      {groups.map((grp) => (
        <section key={grp.month} className="month-group">
          <h3 className="month-head">{monthName(grp.month)} <span className="muted small">· {grp.games.length}</span></h3>
          <ul className="game-list">
            {grp.games.map((g) => <GameRow key={g.id} g={g} reviewed={reviewed?.has(g.id) ?? false} />)}
          </ul>
        </section>
      ))}

      {sync && mine.length > 0 && !olderDone && (
        <button className="wide" disabled={status.busy} onClick={async () => {
          const r = await loadOlderGames();
          if (r === null && !status.error) setOlderDone(true);
        }}>Load older games</button>
      )}

      <details className="limits">
        <summary>Why isn't my latest game here?</summary>
        <p className="muted small">chess.com can take a while to publish a finished game, so it may not appear straight away.</p>
        <p className="muted small">There's no server, so syncing only happens while the app is open. Games played while it was closed appear the next time you open it.</p>
      </details>
    </section>
  );
}

function GameRow({ g, reviewed }: { g: GameRecord; reviewed: boolean }) {
  const me = g.userColor === "w" ? g.white : g.black;
  const opp = g.userColor === "w" ? g.black : g.white;
  const res = g.source === "paste" ? null : outcome(me.result);
  return (
    <li>
      <button className="game-row" onClick={() => navigate(`review/${encodeURIComponent(g.id)}`)}>
        {g.isNew && <span className="new-dot" aria-label="New" />}
        <span className={`result-chip ${res ?? "none"}`} aria-label={res ?? "pasted"}>{res === "win" ? "W" : res === "draw" ? "½" : res === "loss" ? "L" : "PGN"}</span>
        <span className="game-main">
          <span className="game-opp">
            <span className={`swatch ${g.userColor === "w" ? "white" : "black"}`} title={`You played ${g.userColor === "w" ? "White" : "Black"}`} />
            <strong>{opp.username}</strong> {opp.rating ? <span className="muted">({opp.rating})</span> : null}
          </span>
          <span className="muted small game-meta">
            {[me.rating ? `You ${me.rating}` : null, g.timeClass !== "unknown" ? `${cap(g.timeClass)} ${formatTimeControl(g.timeControl)}` : null, formatDate(g.endTime)].filter(Boolean).join(" · ")}
          </span>
          {g.opening && <span className="muted small game-opening">{g.opening}</span>}
        </span>
        {reviewed && <span className="reviewed" title="Reviewed" aria-label="Reviewed">✓</span>}
      </button>
    </li>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

type GameType = "bullet" | "blitz" | "rapid" | "daily" | "pasted";
const TYPES: GameType[] = ["bullet", "blitz", "rapid", "daily", "pasted"];
const TYPE_NAMES: Record<GameType, string> = { bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", daily: "Daily", pasted: "Pasted" };
const RESULTS = ["all", "win", "draw", "loss"] as const;
const RESULT_NAMES: Record<(typeof RESULTS)[number], string> = { all: "Any result", win: "Wins", draw: "Draws", loss: "Losses" };

interface Filter {
  type: "all" | GameType;
  result: (typeof RESULTS)[number];
  month: string; // "all" or "YYYY-MM" in local time
  order: "newest" | "oldest";
}

function typeOf(g: GameRecord): GameType | "other" {
  if (g.source === "paste") return "pasted";
  return g.timeClass === "unknown" ? "other" : g.timeClass;
}

/** The user's result; pasted games use the PGN result. */
function resultOf(g: GameRecord): "win" | "draw" | "loss" | null {
  if (g.source !== "paste") return outcome((g.userColor === "w" ? g.white : g.black).result);
  const r = /\[Result "([^"]+)"\]/.exec(g.pgn)?.[1];
  if (r === "1/2-1/2") return "draw";
  if (r === "1-0") return g.userColor === "w" ? "win" : "loss";
  if (r === "0-1") return g.userColor === "b" ? "win" : "loss";
  return null;
}

/** Month in the user's local time, so a game late on the 31st is in the month they played it. */
function monthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthName(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

const FILTER_KEY = "chess254.gameFilter";
const DEFAULT_FILTER: Filter = { type: "all", result: "all", month: "all", order: "newest" };
function loadFilter(): Filter {
  try {
    return { ...DEFAULT_FILTER, ...JSON.parse(sessionStorage.getItem(FILTER_KEY) ?? "{}") };
  } catch {
    return DEFAULT_FILTER;
  }
}
function saveFilter(f: Filter): Filter {
  sessionStorage.setItem(FILTER_KEY, JSON.stringify(f));
  return f;
}
