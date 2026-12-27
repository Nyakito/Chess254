import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES, CLUB_URL, community, leaderboard, useCommunity, type Category } from "../community/community";
import { db } from "../db";
import { timeAgo } from "../lib/format";

const NAMES: Record<Category, string> = { rapid: "Rapid", blitz: "Blitz", bullet: "Bullet", daily: "Daily" };

/** The Chess +254 club on chess.com, ranked by rating. "Coming soon" while chess.com hides its members. */
export function CommunityScreen() {
  const sync = useLiveQuery(() => db.sync.get("sync"), []);
  const c = useCommunity();
  const [cat, setCat] = useState<Category>("rapid");
  const me = sync?.username.toLowerCase();

  useEffect(() => {
    void community.init().then(() => community.refresh());
  }, []);

  const members = useMemo(() => c.usernames.map((u) => c.members[u]).filter((m): m is NonNullable<typeof m> => !!m), [c]);
  const board = useMemo(() => leaderboard(members, cat), [members, cat]);
  const myRow = board.find((m) => m.username === me);
  const clubName = c.club?.name ?? "Chess +254";

  return (
    <section className="insight community">
      <header className="club-head">
        {c.club?.icon ? <img src={c.club.icon} alt="" width={56} height={56} /> : <span className="club-icon" aria-hidden="true">+254</span>}
        <div>
          <h2>{clubName}</h2>
          <p className="muted small">
            {c.club ? `${c.club.members} members on chess.com` : "The club leaderboard"}
            {c.updatedAt && !c.hidden ? ` · updated ${timeAgo(c.updatedAt)}` : ""}
          </p>
        </div>
        {!c.hidden && (
          <button className="icon" aria-label="Refresh" disabled={c.loading} onClick={() => void community.refresh(true)}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 5V2L8 6l4 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z" /></svg>
          </button>
        )}
      </header>

      {c.hidden ? (
        <div className="panel empty-state coming-soon" data-testid="coming-soon">
          <span className="soon-chip">Coming soon</span>
          <h3>The {clubName} leaderboard</h3>
          <p className="muted">Everyone in the club, ranked from highest to lowest in rapid, blitz, bullet and daily.
            chess.com isn't sharing the club's member list yet. The app checks again every day and switches it on by itself.</p>
          <a className="button" href={CLUB_URL} target="_blank" rel="noreferrer">Open the club on chess.com</a>
        </div>
      ) : (
        <>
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
              <p className="muted">{c.loading ? "Loading players…" : c.error ? "Couldn't load the club. Check your connection and refresh." : `No ${NAMES[cat].toLowerCase()} ratings yet.`}</p>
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
                </li>
              ))}
            </ol>
          )}
          <p className="muted small center-text">Members of the club on chess.com, with their public ratings. Join the club to appear here.</p>
        </>
      )}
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
