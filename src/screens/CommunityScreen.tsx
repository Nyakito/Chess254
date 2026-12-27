import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES, community, leaderboard, useCommunity, type Category } from "../community/community";
import { db } from "../db";
import { timeAgo } from "../lib/format";

const NAMES: Record<Category, string> = { rapid: "Rapid", blitz: "Blitz", bullet: "Bullet", daily: "Daily" };

/** Everyone in the club, plus players added here, ranked by their chess.com rating. */
export function CommunityScreen() {
  const sync = useLiveQuery(() => db.sync.get("sync"), []);
  const c = useCommunity();
  const [cat, setCat] = useState<Category>("rapid");
  const [name, setName] = useState("");
  const me = sync?.username.toLowerCase();

  useEffect(() => {
    void community.init().then(() => community.refresh(false, me));
  }, [me]);

  const members = useMemo(() => Object.values(c.members).filter((m) => c.usernames.includes(m.username) || m.username === me), [c, me]);
  const board = useMemo(() => leaderboard(members, cat), [members, cat]);
  const myRow = board.find((m) => m.username === me);

  return (
    <section className="insight community">
      <header className="club-head">
        {c.club?.icon ? <img src={c.club.icon} alt="" width={56} height={56} /> : <span className="club-icon" aria-hidden="true">+254</span>}
        <div>
          <h2>{c.club?.name ?? "Community"}</h2>
          <p className="muted small">
            {c.club ? `${c.club.members} members on chess.com` : "Players ranked by their chess.com rating"}
            {c.updatedAt ? ` · updated ${timeAgo(c.updatedAt)}` : ""}
          </p>
        </div>
        <button className="icon" aria-label="Refresh" disabled={c.loading} onClick={() => void community.refresh(true, me)}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 5V2L8 6l4 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z" /></svg>
        </button>
      </header>

      {c.progress && c.progress.total > 0 && (
        <div className="backlog">
          <span className="muted small">Fetching ratings: {c.progress.done} of {c.progress.total}…</span>
          <div className="progress thin"><div style={{ width: `${(c.progress.done / c.progress.total) * 100}%` }} /></div>
        </div>
      )}
      {c.error && <p className="notice small">{c.error}</p>}

      <div className="chips" role="radiogroup" aria-label="Category">
        {CATEGORIES.map((k) => (
          <button key={k} role="radio" aria-checked={cat === k} className={`chip${cat === k ? " on" : ""}`} onClick={() => setCat(k)}>{NAMES[k]}</button>
        ))}
      </div>

      {myRow && <p className="you-rank">You're <strong>#{myRow.rank}</strong> of {board.length} in {NAMES[cat].toLowerCase()}, rated <strong>{myRow.rating}</strong>.</p>}

      {board.length === 0 ? (
        <div className="panel empty-state">
          <p className="muted">{c.loading ? "Loading players…" : `No ${NAMES[cat].toLowerCase()} ratings yet. Add players below.`}</p>
        </div>
      ) : (
        <ol className="leaderboard" data-testid="leaderboard">
          {board.map((m) => (
            <li key={m.username} className={`${m.username === me ? "me" : ""} ${m.rank <= 3 ? `top top${m.rank}` : ""}`}>
              <span className="rank">{m.rank <= 3 ? <Medal n={m.rank} /> : m.rank}</span>
              <span className="lb-avatar" aria-hidden="true">{m.username[0].toUpperCase()}</span>
              <a className="lb-name" href={`https://www.chess.com/member/${encodeURIComponent(m.username)}`} target="_blank" rel="noreferrer">
                {m.username}{m.username === me && <span className="you-chip">You</span>}
              </a>
              <span className="lb-rating"><strong>{m.rating}</strong><span className="muted small">{m.games[cat] ?? 0} games</span></span>
              {c.added.includes(m.username) && m.username !== me && (
                <button className="link small" aria-label={`Remove ${m.username}`} onClick={() => void community.remove(m.username)}>×</button>
              )}
            </li>
          ))}
        </ol>
      )}

      <form className="add-player" onSubmit={(e) => { e.preventDefault(); void community.add(name); setName(""); }}>
        <label htmlFor="add-player" className="muted small">Add a player by chess.com username</label>
        <div className="row">
          <input id="add-player" value={name} onChange={(e) => setName(e.target.value)} placeholder="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          <button className="primary" disabled={!name.trim()}>Add</button>
        </div>
        <p className="muted small">Only public ratings are shown. Added players are saved on this device only.</p>
      </form>
    </section>
  );
}

function Medal({ n }: { n: number }) {
  const color = ["#e8c14a", "#c9cdd3", "#cd8a52"][n - 1];
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-label={`#${n}`}>
      <circle cx="12" cy="13" r="8" fill={color} />
      <text x="12" y="17" textAnchor="middle" fontSize="11" fontWeight="800" fill="#2b2926">{n}</text>
    </svg>
  );
}
