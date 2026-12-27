import { useMemo } from "react";
import { Badge, LABEL_META } from "../components/Badge";
import { ReviewBacklog } from "../components/ReviewBacklog";
import { useInsightsData } from "../insights/data";
import { formatSeconds, pct, timeReport } from "../insights/time";
import { navigate } from "../lib/router";

/** Time trouble: mistakes by time left on the clock, and the moves that took longest. */
export function TimeScreen() {
  const data = useInsightsData();
  const report = useMemo(() => (data ? timeReport(data.reviewed, data.games) : null), [data]);
  if (!data || !report) return <div className="center muted"><span className="spinner" /></div>;
  const timed = data.games.filter((g) => g.source === "chesscom" && g.timeClass !== "daily");
  const maxRate = Math.max(0.01, ...report.buckets.map((b) => (b.moves ? b.errors / b.moves : 0)));

  return (
    <section className="insight">
      <header className="insight-head">
        <h2>Time trouble</h2>
        <p className="muted">chess.com saves your clock after every move. Here's what it says about your play.</p>
      </header>

      <ReviewBacklog games={timed} reviewed={new Set(data.reviews.keys())} limit={10} />

      {report.finished > 0 && (
        <div className="stat-row">
          <div className="stat"><strong>{report.lostOnTime}</strong><span className="muted small">games lost on time, of {report.finished}</span></div>
          <div className="stat"><strong>{report.games}</strong><span className="muted small">reviewed games with clocks</span></div>
        </div>
      )}

      {report.games === 0 ? (
        <div className="panel empty-state">
          <h3>No clock data yet</h3>
          <p className="muted">Review some bullet, blitz or rapid games. Daily games and pasted games without clock times aren't counted.</p>
        </div>
      ) : (
        <>
          {report.verdict && <div className="headline-card"><span className="headline-kicker">Verdict</span><p className="headline-text">{report.verdict}</p></div>}

          <div className="panel">
            <h3>Mistakes by time left</h3>
            <p className="muted small">Share of your moves that were a mistake, miss or blunder, by how much time you had before the move.</p>
            <ul className="clock-bars">
              {report.buckets.map((b) => {
                const rate = b.moves ? b.errors / b.moves : 0;
                return (
                  <li key={b.name}>
                    <span className="clock-name">{b.name}</span>
                    <span className="bar big" aria-hidden="true"><span style={{ width: `${(rate / maxRate) * 100}%`, background: rate > 0.15 ? LABEL_META.blunder.color : rate > 0.07 ? LABEL_META.mistake.color : LABEL_META.good.color }} /></span>
                    <span className="clock-val">{b.moves ? pct(rate) : "–"}<span className="muted small"> {b.moves ? `${b.errors}/${b.moves}` : "no moves"}</span></span>
                  </li>
                );
              })}
            </ul>
            <p className="muted small">Blunders with under 30 seconds left: <strong>{report.buckets[0].blunders + report.buckets[1].blunders}</strong>.</p>
          </div>

          <div className="panel">
            <h3>Where your time goes</h3>
            <div className="phase-bar" aria-label="Share of thinking time by phase">
              {report.phases.map((p, i) => p.share > 0 && (
                <span key={p.name} className={`phase p${i}`} style={{ flexGrow: p.share }} title={`${p.name}: ${pct(p.share)}`}>
                  {p.share >= 0.12 ? `${p.name} ${pct(p.share)}` : ""}
                </span>
              ))}
            </div>
            <p className="muted small">Opening is moves 1 to 12, endgame from move 31.</p>
          </div>

          <div className="panel">
            <h3>Your longest thinks</h3>
            {report.longThinks.length === 0 ? <p className="muted">No move took more than a tenth of your starting time. Nicely paced.</p> : (
              <ul className="think-list">
                {report.longThinks.map((t) => (
                  <li key={`${t.gameId}:${t.ply}`}>
                    <button className="slip" onClick={() => navigate(`review/${encodeURIComponent(t.gameId)}/${t.ply}`)}>
                      <Badge label={t.label} size={22} />
                      <span><strong>{Math.ceil(t.ply / 2)}{t.ply % 2 ? "." : "..."} {t.san}</strong> <span className="muted">· {formatSeconds(t.spent)} ({pct(t.share)} of your time)</span></span>
                      <span className="muted small">{["mistake", "miss", "blunder", "inaccuracy"].includes(t.label) ? "and still went wrong" : "worth it"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
