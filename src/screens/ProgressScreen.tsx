import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "../components/Icon";
import { ReviewBacklog } from "../components/ReviewBacklog";
import { TrendChart } from "../components/TrendChart";
import { db } from "../db";
import { useInsightsData } from "../insights/data";
import { ENDGAME_LESSONS, LESSONS_PASSED_KEY } from "../lessons/endgame";
import { navigate } from "../lib/router";
import { ACTIVITY_KEY, backfillActivity, streakOf } from "../progress/activity";
import { fillMissingThemes, MIN_ATTEMPTS, rankThemes } from "../progress/themes";
import { loadMeta, themeName } from "../puzzles/puzzles";
import { newRating, PUZZLE_RATING_KEY, type PuzzleRating } from "../puzzles/rating";

const GREEN = "#81b64c";
const BLUE = "#5b8bb0";
const DAY = ["S", "M", "T", "W", "T", "F", "S"];

export function useStreak() {
  useEffect(() => { void backfillActivity(); }, []);
  const days = useLiveQuery(async () => ((await db.kv.get(ACTIVITY_KEY))?.value as string[] | undefined) ?? [], []);
  return useMemo(() => (days ? streakOf(days) : undefined), [days]);
}

/** Progress: streak, puzzle rating over time, accuracy over my reviewed games, weakest themes. */
export function ProgressScreen() {
  const streak = useStreak();
  const rating = useLiveQuery(async () => ((await db.kv.get(PUZZLE_RATING_KEY))?.value as PuzzleRating | undefined) ?? newRating(), []);
  const attempts = useLiveQuery(() => db.puzzleLog.toArray(), []);
  const passed = useLiveQuery(async () => ((await db.kv.get(LESSONS_PASSED_KEY))?.value as Record<string, number> | undefined) ?? {}, []);
  const lines = useLiveQuery(() => db.openingCards.count(), []);
  const data = useInsightsData();
  const [themesReady, setThemesReady] = useState(false);
  useEffect(() => {
    loadMeta().then(fillMissingThemes).catch(() => {}).finally(() => setThemesReady(true));
  }, []);

  const accuracy = useMemo(() => {
    if (!data) return null;
    return data.reviewed
      .map(({ game, review }) => ({ game, acc: review.accuracy[game.userColor] }))
      .filter((r): r is { game: typeof r.game; acc: number } => r.acc !== null)
      .sort((a, b) => a.game.endTime - b.game.endTime)
      .slice(-50);
  }, [data]);
  const weakest = useMemo(() => (attempts && rating ? rankThemes(attempts, rating.history).slice(0, 3) : []), [attempts, rating]);
  const rankedTries = attempts?.filter((a) => a.mode !== "rush").length ?? 0;

  if (!streak || !rating || !attempts || !data || !accuracy || !passed) return <div className="center muted"><span className="spinner" /></div>;
  const lessonsDone = ENDGAME_LESSONS.filter((l) => l.tasks.every((_, i) => passed[`${l.id}:${i}`])).length;
  const avg = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;
  const last10 = accuracy.slice(-10).map((a) => a.acc);
  const prev10 = accuracy.slice(-20, -10).map((a) => a.acc);
  const chesscom = data.games.filter((g) => g.source === "chesscom");
  const opp = (g: (typeof accuracy)[number]["game"]) => (g.userColor === "w" ? g.black.username : g.white.username);

  return (
    <section className="insight progress-screen">
      <header className="insight-head">
        <h2>Progress</h2>
        <p className="muted">How your practice is going, from everything on this device.</p>
      </header>

      <div className="streak-card" data-testid="streak">
        <div className="streak-main">
          <span className="streak-icon" aria-hidden="true"><Icon name="flame" size={30} /></span>
          <div>
            <div className="big-rating">{streak.current} <span className="streak-unit">day{streak.current === 1 ? "" : "s"}</span></div>
            <span className="muted small">
              {streak.current === 0 ? "Solve a puzzle or play a lesson to start a streak."
                : streak.today ? "Done for today." : "Practise today to keep it going."}
              {streak.best > streak.current ? ` Best: ${streak.best} days.` : ""}
            </span>
          </div>
        </div>
        <ol className="streak-week" aria-label="The last 7 days">
          {streak.week.map((d) => {
            const [y, m, day] = d.key.split("-").map(Number);
            return <li key={d.key} className={d.active ? "on" : ""} title={d.key}><span>{DAY[new Date(y, m - 1, day).getDay()]}</span></li>;
          })}
        </ol>
      </div>

      <div className="stat-row three">
        <div className="stat"><strong>{rating.games}</strong><span className="muted small">rated puzzles</span></div>
        <div className="stat"><strong>{lessonsDone}/{ENDGAME_LESSONS.length}</strong><span className="muted small">endgame lessons</span></div>
        <div className="stat"><strong>{lines ?? 0}</strong><span className="muted small">opening lines learning</span></div>
      </div>

      <div className="panel">
        <div className="row-between">
          <h3>Puzzle rating</h3>
          <strong className="chart-now" style={{ color: GREEN }}>{rating.rating}</strong>
        </div>
        {rating.history.length >= 2 ? (
          <TrendChart title="Puzzle rating" color={GREEN} format={(v) => String(Math.round(v))}
            points={rating.history.map(([t, r]) => ({ t, y: r, label: "End of day" }))} />
        ) : (
          <p className="muted small">Play rated puzzles on two different days to see your rating over time.</p>
        )}
        <button className="link" onClick={() => navigate("puzzles/rated")}>Play rated puzzles →</button>
      </div>

      <div className="panel">
        <div className="row-between">
          <h3>Accuracy</h3>
          {last10.length > 0 && <strong className="chart-now" style={{ color: BLUE }}>{Math.round(avg(last10))}%</strong>}
        </div>
        {accuracy.length >= 2 ? (
          <>
            <p className="muted small">
              Your accuracy in your last {accuracy.length} reviewed games. Average of the last {last10.length}: {Math.round(avg(last10))}%
              {prev10.length >= 5 ? `, ${avg(last10) >= avg(prev10) ? "up" : "down"} from ${Math.round(avg(prev10))}% in the 10 before` : ""}. Tap a point twice to open its review.
            </p>
            <TrendChart title="Accuracy per game" color={BLUE} domain={[0, 100]} format={(v) => `${Math.round(v)}%`}
              points={accuracy.map((a) => ({ t: a.game.endTime, y: a.acc, label: `vs ${opp(a.game)}` }))}
              onSelect={(i) => navigate(`review/${encodeURIComponent(accuracy[i].game.id)}`)} />
          </>
        ) : (
          <p className="muted small">Review two or more games to see your accuracy over time.</p>
        )}
        <ReviewBacklog games={chesscom} reviewed={new Set(data.reviews.keys())} limit={10} />
      </div>

      <div className="panel">
        <h3>Weakest themes</h3>
        {weakest.length ? (
          <>
            <p className="muted small">Where you solve fewer puzzles than your rating says you should. Rush isn't counted.</p>
            <ul className="weak-list">
              {weakest.map((w) => (
                <li key={w.theme} className="weak">
                  <span className="menu-text">
                    <strong>{themeName(w.theme)}</strong>
                    <span className="muted small">{w.solved} of {w.attempts} solved</span>
                  </span>
                  <button className="primary" onClick={() => navigate(`puzzles/theme/${w.theme}`)}>Practise this</button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="muted small">
            {!themesReady ? "Working it out…" : rankedTries >= MIN_ATTEMPTS * 3 ? "No weak themes: you solve at least as many as your rating predicts in every theme you've played enough. Keep going!" : `A theme shows here after ${MIN_ATTEMPTS} puzzles with it, if you solve fewer than your rating predicts. You've done ${rankedTries} rated or themed puzzle${rankedTries === 1 ? "" : "s"} so far.`}
          </p>
        )}
      </div>

      <button className="menu-card" onClick={() => navigate("settings")}>
        <span className="menu-icon browse" aria-hidden="true"><Icon name="save" size={28} /></span>
        <span className="menu-text">
          <strong>Back up my data</strong>
          <span className="muted small">Clearing the browser deletes it. Save it as one file in Settings.</span>
        </span>
        <span className="chev"><Icon name="arrow" /></span>
      </button>
    </section>
  );
}
