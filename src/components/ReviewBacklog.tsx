import type { GameRecord } from "../db";
import { reviewQueue, useReviewQueue } from "../review/queue";

/**
 * How complete the numbers are ("From 8 of 12 games"), with a button that reviews the rest in
 * the background, newest first. Never hides that some games aren't counted.
 */
export function ReviewBacklog({ games, reviewed, limit, what = "games" }: {
  games: GameRecord[];
  reviewed: Set<string>;
  /** Review at most this many at a time (the newest), so a long history doesn't drain the battery. */
  limit?: number;
  what?: string;
}) {
  const q = useReviewQueue();
  const todo = games.filter((g) => !reviewed.has(g.id)).sort((a, b) => b.endTime - a.endTime);
  const batch = limit ? todo.slice(0, limit) : todo;
  const done = games.length - todo.length;
  if (!games.length) return null;
  if (!todo.length && !q.running) return <p className="muted small coverage">From all {games.length} {what}.</p>;
  return (
    <div className="backlog" data-testid="backlog">
      <div className="backlog-text">
        <strong>From {done} of {games.length} {what}</strong>
        {q.running ? (
          <span className="muted small">Reviewing {q.done + 1} of {q.total}…</span>
        ) : (
          <span className="muted small">{todo.length} not reviewed yet. Reviews run on this device{batch.length > 3 ? " and take about a minute each" : ""}.</span>
        )}
        {q.error && <span className="error small">{q.error}</span>}
      </div>
      {q.running ? (
        <button onClick={() => reviewQueue.pause()}>Pause</button>
      ) : (
        <button className="primary" onClick={() => void reviewQueue.start(batch.map((g) => g.id))}>
          Review {batch.length === todo.length ? (todo.length === 1 ? "it" : `all ${todo.length}`) : `the latest ${batch.length}`}
        </button>
      )}
      {q.running && (
        <div className="progress thin" aria-hidden="true">
          <div style={{ width: `${((q.done + q.progress) / Math.max(1, q.total)) * 100}%` }} />
        </div>
      )}
    </div>
  );
}
