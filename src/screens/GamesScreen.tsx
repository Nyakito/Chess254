import { useEffect, useState } from "react";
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

  if (sync === undefined && games === undefined) return <div className="center muted"><span className="spinner" /></div>;
  const mine = (games ?? []).filter((g) => g.source === "paste" || g.owner === sync?.username.toLowerCase());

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

      <ul className="game-list">
        {mine.map((g) => <GameRow key={g.id} g={g} reviewed={reviewed?.has(g.id) ?? false} />)}
      </ul>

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
