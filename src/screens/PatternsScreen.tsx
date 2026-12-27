import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { Badge } from "../components/Badge";
import { PieceIcon } from "../components/PieceIcon";
import { ReviewBacklog } from "../components/ReviewBacklog";
import { db } from "../db";
import { useInsightsData } from "../insights/data";
import { allowedPhrase, missedPhrase, motifName } from "../insights/motifs";
import { collectSlips, findPatterns, type Pattern } from "../insights/patterns";
import { formatDate } from "../lib/format";
import { navigate } from "../lib/router";

/** Mistake patterns: what keeps going wrong across my reviewed games, with drills for exactly that. */
export function PatternsScreen() {
  const data = useInsightsData();
  const due = useLiveQuery(() => db.drills.where("due").belowOrEqual(Date.now()).count(), []);
  const slips = useMemo(() => (data ? collectSlips(data.reviewed) : []), [data]);
  const report = useMemo(() => findPatterns(slips, 20), [slips]);
  if (!data) return <div className="center muted"><span className="spinner" /></div>;
  const reviewedIds = new Set(data.reviews.keys());
  const puzzles = slips.filter((s) => s.puzzle).length;
  const top = report.patterns[0];

  return (
    <section className="insight">
      <header className="insight-head">
        <h2>Mistake patterns</h2>
        <p className="muted">What keeps going wrong in your games, found on the board, and puzzles to fix it.</p>
      </header>

      <ReviewBacklog games={data.games} reviewed={reviewedIds} limit={10} />

      {report.recent === 0 ? (
        <div className="panel empty-state">
          <span className="empty-icon" aria-hidden="true"><PieceIcon piece="n" size={44} /></span>
          <h3>{data.reviewed.length ? "No mistakes found yet" : "Review a few games to find your patterns"}</h3>
          <p className="muted">{data.reviewed.length
            ? `None of your ${data.reviewed.length} reviewed games has a mistake, miss or blunder. Impressive.`
            : "Every mistake, miss and blunder is checked for forks, pins, skewers, free pieces and mates."}</p>
        </div>
      ) : (
        <>
          <div className="headline-card" data-testid="headline">
            <span className="headline-kicker">Your biggest pattern</span>
            <p className="headline-text">{report.headline ?? `Your last ${report.recent} mistakes don't share a pattern yet. Keep reviewing.`}</p>
            {top && report.headline && (
              <button className="primary" onClick={() => navigate(`practice/${encodeURIComponent(top.key)}`)}>
                Practise {motifName(top.motif, true)}
              </button>
            )}
          </div>

          <div className="practice-row">
            <button className="tile" onClick={() => navigate("practice/due")} disabled={!due && !puzzles}>
              <strong>{due ? `${due} due` : `${puzzles} puzzles`}</strong>
              <span className="muted small">{due ? "Puzzles to repeat today" : "From your own games"}</span>
            </button>
            <button className="tile" onClick={() => navigate("time")}>
              <strong>Time trouble</strong>
              <span className="muted small">Mistakes by clock</span>
            </button>
          </div>

          <h3 className="section-title">Last {report.recent} mistakes, by idea</h3>
          <ul className="pattern-list">
            {report.patterns.map((p) => <PatternRow key={p.key} p={p} of={report.recent} />)}
          </ul>

          <h3 className="section-title">Recent slips</h3>
          <ul className="slip-list">
            {slips.slice(0, 8).map((s) => (
              <li key={s.id}>
                <button className="slip" onClick={() => navigate(`review/${encodeURIComponent(s.gameId)}/${s.ply}`)}>
                  <Badge label={s.label} size={22} />
                  <span><strong>{Math.ceil(s.ply / 2)}{s.ply % 2 ? "." : "..."} {s.san}</strong> <span className="muted">· {s.kind === "missed" ? missedPhrase(s.motif) : allowedPhrase(s.motif)}</span></span>
                  <span className="muted small">{formatDate(s.endTime)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function PatternRow({ p, of }: { p: Pattern; of: number }) {
  const puzzles = p.slips.filter((s) => s.puzzle).length;
  return (
    <li className="pattern">
      <span className="pattern-icon" aria-hidden="true">{p.motif.piece ? <PieceIcon piece={p.motif.piece} size={28} /> : <MotifGlyph motif={p.motif.motif} />}</span>
      <span className="pattern-main">
        <strong>{p.kind === "missed" ? "Missed " : ""}{cap(motifName(p.motif, true))}{p.kind === "allowed" ? " against you" : ""}</strong>
        <span className="bar" aria-hidden="true"><span style={{ width: `${(p.slips.length / of) * 100}%` }} /></span>
        <span className="muted small">{p.slips.length} of {of}</span>
      </span>
      <button onClick={() => navigate(`practice/${encodeURIComponent(p.key)}`)} disabled={!puzzles} aria-label={`Practise ${motifName(p.motif, true)}`}>
        {puzzles ? `Practise ${puzzles}` : "No puzzle"}
      </button>
    </li>
  );
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function MotifGlyph({ motif }: { motif: string }) {
  const d = motif === "mate" || motif === "backRank" ? "M12 2l2.5 5 5.5.8-4 3.9.9 5.5L12 14.6 7.1 17.2l.9-5.5-4-3.9 5.5-.8z" : "M4 12h16M12 4v16";
  return <svg width="26" height="26" viewBox="0 0 24 24"><path d={d} fill={motif === "mate" || motif === "backRank" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
}
