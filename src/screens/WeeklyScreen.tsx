import { useMemo, useState } from "react";
import { Badge, LABEL_META } from "../components/Badge";
import { GameBoard } from "../components/GameBoard";
import { ReviewBacklog } from "../components/ReviewBacklog";
import type { GameRecord } from "../db";
import { useInsightsData } from "../insights/data";
import { formatSeconds } from "../insights/time";
import { previousWeek, TIME_CLASSES, weekEnd, weekReport, weekStart, withSuggestion, type OpponentPick, type WeekFilter, type WeekReport } from "../insights/weekly";
import { navigate } from "../lib/router";

const TC_NAME: Record<string, string> = { all: "All games", bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", daily: "Daily" };

export function WeeklyScreen() {
  const data = useInsightsData();
  const [start, setStart] = useState(() => weekStart(Date.now()));
  const [filter, setFilter] = useState<WeekFilter>("all");
  const [sharing, setSharing] = useState<string | null>(null);

  const r = useMemo(() => (data ? withSuggestion(weekReport(data.games, data.reviews, start, filter)) : null), [data, start, filter]);
  const prev = useMemo(() => (data ? weekReport(data.games, data.reviews, previousWeek(start), filter) : null), [data, start, filter]);
  if (!data || !r || !prev) return <div className="center muted"><span className="spinner" /></div>;
  if (!data.username) {
    return (
      <section className="panel narrow empty-state">
        <h2>Weekly report</h2>
        <p className="muted">Connect your chess.com username and each week's games are summed up here. Pasted games don't count.</p>
        <button className="primary" onClick={() => navigate("connect")}>Connect chess.com</button>
      </section>
    );
  }
  const isCurrent = start === weekStart(Date.now());
  const range = `${new Date(start).toLocaleDateString(undefined, { day: "numeric", month: "short" })} – ${new Date(weekEnd(start) - 1).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
  const userColor = r.bestMove ? (data.games.find((g) => g.id === r.bestMove!.gameId)?.userColor ?? null) : null;

  async function share() {
    setSharing("Drawing your card…");
    try {
      const { renderWeekCard, shareCard, APP_URL } = await import("../insights/card");
      const blob = await renderWeekCard(r!, data!.username!, userColor);
      const res = await shareCard(blob, `chess254-week-${new Date(start).toISOString().slice(0, 10)}.png`, `My chess week on Chess +254 · https://${APP_URL}/`);
      setSharing(res === "downloaded" ? "Saved the picture. Share it from your downloads." : null);
    } catch (e) {
      setSharing(e instanceof Error ? e.message : "Couldn't share the card.");
    }
  }

  return (
    <section className="insight weekly">
      <header className="week-nav">
        <button className="icon" aria-label="Previous week" onClick={() => setStart(previousWeek(start))}>‹</button>
        <div className="center-text">
          <h2>{isCurrent ? "This week" : range}</h2>
          {isCurrent && <span className="muted small">{range}</span>}
        </div>
        <button className="icon" aria-label="Next week" disabled={isCurrent} onClick={() => setStart(weekEnd(start))}>›</button>
      </header>

      <div className="chips" role="radiogroup" aria-label="Time control">
        {(["all", ...TIME_CLASSES] as WeekFilter[]).map((t) => (
          <button key={t} role="radio" aria-checked={filter === t} className={`chip${filter === t ? " on" : ""}`} onClick={() => setFilter(t)}>{TC_NAME[t]}</button>
        ))}
      </div>

      {r.record.total === 0 ? (
        <div className="panel empty-state">
          <h3>{isCurrent ? "No games yet this week" : "A quiet week"}</h3>
          <p className="muted">{isCurrent ? "Play a game on chess.com and it appears here on its own. Good luck!" : "No games that week. Rest is part of training too."}</p>
        </div>
      ) : (
        <>
          <div className="week-hero">
            <div className="record">
              <Num n={r.record.win} label="Won" cls="win" />
              <Num n={r.record.draw} label="Drawn" cls="draw" />
              <Num n={r.record.loss} label="Lost" cls="loss" />
            </div>
            <p className="muted small center-text">
              {r.record.total} games · {pctOf(r.record.winRate)} won <Delta now={r.record.winRate} before={prev.record.winRate} pct />
              {" "}· last week {prev.record.total}
            </p>
            {r.ratings.length > 0 && (
              <div className="rating-chips">
                {r.ratings.map((rc) => (
                  <span key={rc.timeClass} className={`rating-chip ${rc.change >= 0 ? "up" : "down"}`} title={rc.fromFirstGame ? "Measured from this week's first game: no earlier rated game found" : `From ${rc.from}`}>
                    {TC_NAME[rc.timeClass]} <strong>{rc.to}</strong> {rc.change >= 0 ? "▲" : "▼"} {Math.abs(rc.change)}{rc.fromFirstGame ? "*" : ""}
                  </span>
                ))}
              </div>
            )}
            {r.ratings.some((x) => x.fromFirstGame) && <p className="muted small center-text">* Measured from this week's first game.</p>}
            <button className="primary share-btn" onClick={share} disabled={sharing === "Drawing your card…"}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18 16a3 3 0 0 0-2.4 1.2l-6.7-3.4a3 3 0 0 0 0-1.6l6.7-3.4A3 3 0 1 0 15 7l-6.7 3.4a3 3 0 1 0 0 3.2L15 17a3 3 0 1 0 3-1z" /></svg>
              Share my week
            </button>
            {sharing && <p className="muted small center-text">{sharing}</p>}
          </div>

          {r.suggestion && (
            <div className="suggestion">
              <p>{r.suggestion.text}</p>
              {r.suggestion.action && r.suggestion.action !== "review" && <button onClick={() => navigate(r.suggestion!.action!)}>Open</button>}
            </div>
          )}

          <h3 className="section-title">Your moves</h3>
          <ReviewBacklog games={r.games} reviewed={new Set(data.reviews.keys())} what="games this week" />
          {r.labels ? (
            <>
              <div className="label-tiles">
                {(["brilliant", "great", "miss", "mistake", "blunder"] as const).map((l) => (
                  <div key={l} className="label-tile">
                    <Badge label={l} size={28} />
                    <strong>{r.labels![l]}</strong>
                    <span className="muted small">{LABEL_META[l].name}</span>
                  </div>
                ))}
              </div>
              <div className="stat-row">
                <div className="stat"><strong>{fmtAcc(r.accuracy?.all)}</strong><span className="muted small">accuracy <Delta now={r.accuracy?.all ?? null} before={prev.accuracy?.all ?? null} /></span></div>
                <div className="stat"><strong>{fmtAcc(r.accuracy?.w)}</strong><span className="muted small">as White</span></div>
                <div className="stat"><strong>{fmtAcc(r.accuracy?.b)}</strong><span className="muted small">as Black</span></div>
              </div>
              {(r.bestMove || r.costliest) && (
                <div className="moments">
                  {r.bestMove && <Moment title="Best move of the week" m={r.bestMove} games={data.games} />}
                  {r.costliest && <Moment title="Costliest blunder" m={r.costliest} games={data.games} practise />}
                </div>
              )}
              {r.mostAccurate && (
                <button className="slip" onClick={() => navigate(`review/${encodeURIComponent(r.mostAccurate!.game.id)}`)}>
                  <span className="acc-chip">{r.mostAccurate.accuracy.toFixed(1)}</span>
                  <span>Most accurate game: vs <strong>{opp(r.mostAccurate.game)}</strong></span>
                </button>
              )}
            </>
          ) : <p className="muted">Not reviewed yet.</p>}

          <h3 className="section-title">Opponents</h3>
          <div className="pick-grid">
            <Pick title="Strongest opponent" p={r.strongest} />
            <Pick title="Best win" p={r.bestWin} />
            <Pick title="Toughest loss" p={r.toughestLoss} />
            <Pick title="Weakest opponent" p={r.weakest} />
          </div>
          {r.avgOpponent.length > 0 && <p className="muted small">Average opponent: {r.avgOpponent.map((a) => `${TC_NAME[a.timeClass]} ${a.rating}`).join(" · ")}</p>}

          <h3 className="section-title">Openings</h3>
          <div className="pick-grid">
            <OpeningPick title="Most played as White" o={r.openings.white} />
            <OpeningPick title="Most played as Black" o={r.openings.black} />
            {r.openings.best && <OpeningPick title="Best opening" o={r.openings.best} />}
            {r.openings.worst && <OpeningPick title="Worst opening" o={r.openings.worst} />}
          </div>

          <h3 className="section-title">More</h3>
          <dl className="facts">
            <div><dt>As White</dt><dd>{r.byColour.w.games} games · {pctOf(r.byColour.w.winRate)} won</dd></div>
            <div><dt>As Black</dt><dd>{r.byColour.b.games} games · {pctOf(r.byColour.b.winRate)} won</dd></div>
            <div><dt>Longest winning streak</dt><dd>{r.longestStreak}</dd></div>
            {r.bestDay && <div><dt>Best day</dt><dd>{r.bestDay.name}, {pctOf(r.bestDay.winRate)} of {r.bestDay.games}</dd></div>}
            {r.bestTime && <div><dt>Best time to play</dt><dd>{r.bestTime.name}, {pctOf(r.bestTime.winRate)} of {r.bestTime.games}</dd></div>}
            {r.timePlayed !== null && <div><dt>Time played</dt><dd>{formatDuration(r.timePlayed)}</dd></div>}
            <div><dt>How games ended</dt><dd>{r.endings.map((e) => `${e.reason} ${e.count}`).join(" · ")}</dd></div>
          </dl>
        </>
      )}
    </section>
  );
}

const pctOf = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)}%`);
const fmtAcc = (x: number | null | undefined) => (x == null ? "–" : x.toFixed(1));
const opp = (g: GameRecord) => (g.userColor === "w" ? g.black.username : g.white.username);
const formatDuration = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : formatSeconds(s));

function Num({ n, label, cls }: { n: number; label: string; cls: string }) {
  return <div className={`num ${cls}`}><strong>{n}</strong><span>{label}</span></div>;
}

/** The change from last week, next to a number. */
function Delta({ now, before, pct }: { now: number | null; before: number | null; pct?: boolean }) {
  if (now === null || before === null) return null;
  const d = pct ? Math.round((now - before) * 100) : Math.round((now - before) * 10) / 10;
  if (d === 0) return <span className="delta">±0</span>;
  return <span className={`delta ${d > 0 ? "up" : "down"}`}>{d > 0 ? "▲" : "▼"} {Math.abs(d)}{pct ? " pts" : ""}</span>;
}

function Pick({ title, p }: { title: string; p: OpponentPick | null }) {
  if (!p) return <div className="pick muted"><span className="small">{title}</span><span>–</span></div>;
  return (
    <button className="pick" onClick={() => navigate(`review/${encodeURIComponent(p.game.id)}`)}>
      <span className="muted small">{title}</span>
      <strong>{opp(p.game)} <span className="muted">({p.rating})</span></strong>
      <span className={`result-chip ${p.result}`}>{p.result === "win" ? "Won" : p.result === "loss" ? "Lost" : "Draw"}</span>
    </button>
  );
}

function OpeningPick({ title, o }: { title: string; o: WeekReport["openings"]["white"] }) {
  return (
    <div className="pick">
      <span className="muted small">{title}</span>
      {o ? <><strong>{o.name}</strong><span className="muted small">{o.games} games · scored {Math.round(o.score * 100)}%</span></> : <span>–</span>}
    </div>
  );
}

function Moment({ title, m, games, practise }: { title: string; m: NonNullable<WeekReport["bestMove"]>; games: GameRecord[]; practise?: boolean }) {
  const g = games.find((x) => x.id === m.gameId);
  return (
    <div className="moment">
      <span className="muted small">{title}</span>
      <div className="mini-board"><GameBoard id={`m-${m.gameId}-${m.ply}`} fen={m.fen} orientation={g?.userColor === "b" ? "black" : "white"} lastMove={{ from: m.from, to: m.to, label: m.label }} /></div>
      <strong>{Math.ceil(m.ply / 2)}{m.ply % 2 ? "." : "..."} {m.san}</strong>
      <button onClick={() => navigate(`review/${encodeURIComponent(m.gameId)}/${m.ply}`)}>{practise ? "Play it again" : "See it"}</button>
    </div>
  );
}
