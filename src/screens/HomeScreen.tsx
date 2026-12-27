import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { navigate } from "../lib/router";

/** Main menu. Features that don't exist yet are left out, so nothing leads to an empty page. */
export function HomeScreen() {
  const sync = useLiveQuery(() => db.sync.get("sync"), []);
  const counts = useLiveQuery(async () => ({
    games: await db.games.count(),
    fresh: await db.games.filter((g) => g.isNew).count(),
  }), []);
  return (
    <section className="home">
      <button className="menu-card hero" onClick={() => navigate(sync ? "games" : "connect")}>
        <span className="menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="30" height="30"><path fill="currentColor" d="M5 3h10l4 4v14H5zm9 1.5V8h3.5zM8 12h8v1.6H8zm0 3.4h8V17H8zm0-6.8h4v1.6H8z" /></svg>
        </span>
        <span className="menu-text">
          <strong>Review my games</strong>
          <span className="muted small">
            {sync ? `${counts?.games ?? 0} games from ${sync.username}${counts?.fresh ? ` · ${counts.fresh} new` : ""}` : "Connect your chess.com username"}
          </span>
        </span>
        {counts?.fresh ? <span className="new-dot" aria-label="New games" /> : null}
      </button>
      <button className="menu-card" onClick={() => navigate("paste")}>
        <span className="menu-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="26" height="26"><path fill="currentColor" d="M9 2h6v2h3v18H6V4h3zm0 4V5H8v15h8V5h-1v1zm1-2v1h4V4z" /></svg>
        </span>
        <span className="menu-text">
          <strong>Review a PGN</strong>
          <span className="muted small">Paste a game or open a file. Works offline.</span>
        </span>
      </button>
    </section>
  );
}
