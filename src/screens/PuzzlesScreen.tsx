import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { PuzzlePlayer, type PuzzleOutcome } from "../components/PuzzlePlayer";
import { db } from "../db";
import { navigate } from "../lib/router";
import { downloadAll, downloadBytes, offlineCount, puzzleFiles, puzzlesBundled } from "../puzzles/offline";
import { loadMeta, pickPuzzle, THEME_GROUPS, themeName, type Puzzle, type PuzzleMeta } from "../puzzles/puzzles";
import { newRating, PUZZLE_RATING_KEY, rushTarget, type PuzzleRating } from "../puzzles/rating";
import { recordAttempt, RUSH_KEY, saveRush, seenPuzzles, type RushBests } from "../puzzles/store";

function useMeta() {
  const [meta, setMeta] = useState<PuzzleMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadMeta().then(setMeta, () => setError(offlineMessage()));
  }, []);
  return { meta, error };
}

const offlineMessage = () => navigator.onLine
  ? "Couldn't load the puzzles. Try again in a moment."
  : "You're offline. Puzzles need a connection the first time, or download them for offline use on the Puzzles screen.";

function usePuzzleRating(): PuzzleRating | undefined {
  return useLiveQuery(async () => ((await db.kv.get(PUZZLE_RATING_KEY))?.value as PuzzleRating | undefined) ?? newRating(), []);
}

/** The puzzles hub: my rating, rated play, Rush, themes and the offline download. */
export function PuzzlesScreen() {
  const rating = usePuzzleRating();
  const bests = useLiveQuery(async () => ((await db.kv.get(RUSH_KEY))?.value as RushBests | undefined) ?? {}, []);
  const today = useLiveQuery(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    return db.puzzleLog.where("t").aboveOrEqual(d.getTime()).toArray();
  }, []);
  const { meta, error } = useMeta();

  return (
    <section className="puzzles-hub">
      <div className="rating-card">
        <div>
          <span className="headline-kicker">Puzzle rating</span>
          <div className="big-rating" data-testid="puzzle-rating">{rating?.rating ?? "…"}</div>
          <span className="muted small">
            {rating?.games ? `${rating.games} rated puzzle${rating.games === 1 ? "" : "s"}` : "Starts at 1500 and finds your level fast"}
            {today?.length ? ` · ${today.filter((a) => a.solved).length}/${today.length} today` : ""}
          </span>
        </div>
        {rating && rating.history.length > 1 && <Sparkline points={rating.history.map((h) => h[1])} />}
      </div>

      <button className="menu-card hero" onClick={() => navigate("puzzles/rated")}>
        <span className="menu-icon" aria-hidden="true"><Icon name="puzzle" size={30} /></span>
        <span className="menu-text">
          <strong>Play rated puzzles</strong>
          <span className="muted small">Near your level. Your rating moves with each one.</span>
        </span>
        <span className="chev"><Icon name="arrow" /></span>
      </button>

      <div className="rush-row">
        {[3, 5].map((m) => (
          <button key={m} className="tile feature rush-tile" style={{ ["--tile" as string]: m === 3 ? "#e6912c" : "#ca3431" }} onClick={() => navigate(`puzzles/rush/${m}`)}>
            <span className="tile-icon"><Icon name="clock" size={24} /></span>
            <strong>Rush {m} min</strong>
            <span className="muted small">{bests?.[m] ? `Best ${bests[m]}` : "As many as you can, 3 strikes"}</span>
          </button>
        ))}
      </div>

      <button className="today-card" onClick={() => navigate("practice/all")}>
        <span className="today-icon"><Icon name="pattern" size={26} /></span>
        <span className="menu-text">
          <strong>From my games</strong>
          <span className="small">Puzzles made from my own mistakes</span>
        </span>
        <span className="today-go">Open</span>
      </button>

      <h3 className="section-title">By theme</h3>
      {THEME_GROUPS.map((g) => (
        <div key={g.title} className="theme-group">
          <span className="muted small">{g.title}</span>
          <div className="chips">
            {g.themes.map((t) => (
              <button key={t} className="chip" onClick={() => navigate(`puzzles/theme/${t}`)}>{themeName(t)}</button>
            ))}
          </div>
        </div>
      ))}

      {error && <p className="error">{error}</p>}
      {meta && <OfflineBox meta={meta} />}
      <p className="muted small center-text">Puzzles from the <a href="https://database.lichess.org/#puzzles">Lichess puzzle database</a>, CC0.</p>
    </section>
  );
}

function Sparkline({ points }: { points: number[] }) {
  const p = points.slice(-30);
  const lo = Math.min(...p), hi = Math.max(...p), w = 120, h = 44;
  const d = p.map((v, i) => `${i ? "L" : "M"}${(i / (p.length - 1)) * w},${h - 4 - ((v - lo) / Math.max(1, hi - lo)) * (h - 8)}`).join("");
  return (
    <svg className="sparkline" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-label={`Rating trend over ${p.length} days`}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** "Download puzzles for offline use", with the size first. Not shown in the app: they ship in it. */
function OfflineBox({ meta }: { meta: PuzzleMeta }) {
  const [have, setHave] = useState<number | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const total = puzzleFiles(meta).length;
  useEffect(() => { void offlineCount(meta).then(setHave); }, [meta]);
  if (puzzlesBundled()) return <p className="muted small center-text">All {meta.total.toLocaleString()} puzzles are saved in the app and work offline.</p>;
  if (typeof caches === "undefined" || have === null) return null;
  const mb = (downloadBytes(meta) / 1e6).toFixed(1);
  if (have >= total) return <p className="muted small center-text" data-testid="offline-done">All {meta.total.toLocaleString()} puzzles are saved for offline use.</p>;
  return (
    <div className="panel offline-box">
      <strong>Download puzzles for offline use</strong>
      <p className="muted small">{meta.total.toLocaleString()} puzzles, about {mb} MB of storage. Otherwise they load as you play.</p>
      {progress !== null
        ? <div className="progress" aria-label="Downloading"><div style={{ width: `${(progress / total) * 100}%` }} /></div>
        : <button onClick={async () => {
            setError(null); setProgress(0);
            try { await downloadAll(meta, (d) => setProgress(d)); setHave(total); }
            catch (e) { setError(e instanceof Error ? e.message : String(e)); }
            finally { setProgress(null); }
          }}>Download {mb} MB</button>}
      {error && <p className="error small">{error}</p>}
    </div>
  );
}

/** Rated puzzles, or one theme. Both move my puzzle rating. */
export function PuzzleRunScreen({ theme }: { theme?: string }) {
  const rating = usePuzzleRating();
  const { meta, error: metaError } = useMeta();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [change, setChange] = useState<{ from: number; by: number } | null>(null);
  const started = useRef(false);

  const next = useCallback(async () => {
    if (!meta) return;
    setError(null); setChange(null);
    try {
      const r = ((await db.kv.get(PUZZLE_RATING_KEY))?.value as PuzzleRating | undefined) ?? newRating();
      const p = await pickPuzzle(meta, { rating: r.rating, theme, seen: await seenPuzzles() });
      if (!p) setError("No puzzles found for this theme.");
      setPuzzle(p);
    } catch {
      setError(offlineMessage());
    }
  }, [meta, theme]);

  useEffect(() => {
    if (meta && !started.current) { started.current = true; void next(); }
  }, [meta, next]);

  async function onResult(o: PuzzleOutcome) {
    if (!puzzle) return;
    const from = rating?.rating ?? 1500;
    const by = await recordAttempt({ id: puzzle.id, t: Date.now(), solved: o.solved, rating: puzzle.rating, mode: theme ? "theme" : "rated", theme, themes: puzzle.themes });
    if (by !== undefined) setChange({ from, by });
  }

  const title = theme ? themeName(theme) : "Rated puzzles";
  const err = metaError ?? error;
  return (
    <>
      <div className="row-between run-head">
        <span><strong>{title}</strong> <span className="muted small">· rating {rating?.rating ?? "…"}</span></span>
        <button className="link" onClick={() => navigate("puzzles")}>Done</button>
      </div>
      {err ? <p className="error">{err}</p>
        : !puzzle ? <div className="center muted"><span className="spinner" /></div>
        : <PuzzlePlayer key={puzzle.id} puzzle={puzzle} onResult={(o) => void onResult(o)} onNext={() => void next()}
            resultNote={change && (
              <span className={`rating-change ${change.by >= 0 ? "up" : "down"}`} data-testid="rating-change">
                Rating {change.from} → {change.from + change.by} ({change.by >= 0 ? "+" : "−"}{Math.abs(change.by)})
              </span>
            )} />}
    </>
  );
}

function RushClock({ endAt, minutes }: { endAt: number | null; minutes: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endAt) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [endAt]);
  const left = endAt ? Math.max(0, endAt - now) : minutes * 60_000;
  const mm = Math.floor(left / 60_000), ss = Math.floor((left % 60_000) / 1000);
  return <span className={`rush-clock ${left < 20_000 ? "low" : ""}`} data-testid="rush-clock">{mm}:{String(ss).padStart(2, "0")}</span>;
}

type RushResult = { id: string; solved: boolean; rating: number };

/** Rush: as many as possible in 3 or 5 minutes, getting harder, ending at three wrong. */
export function RushScreen({ minutes }: { minutes: number }) {
  const { meta, error: metaError } = useMeta();
  const [results, setResults] = useState<RushResult[]>([]);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [over, setOver] = useState<{ best: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef(new Set<string>());
  const run = useRef(0);

  const strikes = results.filter((r) => !r.solved).length;
  const score = results.length - strikes;

  const load = useCallback(async (n: number, id: number) => {
    if (!meta) return;
    try {
      const p = await pickPuzzle(meta, { rating: rushTarget(n), seen: seen.current, spread: 100 });
      if (id !== run.current) return;
      if (p) seen.current.add(p.id);
      setPuzzle(p);
    } catch {
      setError(offlineMessage());
    }
  }, [meta]);

  const start = useCallback(() => {
    run.current++;
    setResults([]); setOver(null); setPuzzle(null); setEndAt(null);
    void load(0, run.current);
  }, [load]);

  useEffect(() => { if (meta) start(); }, [meta, start]);
  // The clock starts with the first puzzle.
  useEffect(() => { if (puzzle && !endAt && !over) setEndAt(Date.now() + minutes * 60_000); }, [puzzle, endAt, over, minutes]);

  const finish = useCallback(async (score: number) => {
    run.current++;
    setOver({ best: await saveRush(minutes, score) });
  }, [minutes]);

  const scoreRef = useRef(0);
  scoreRef.current = score;
  useEffect(() => {
    if (!endAt || over) return;
    const t = setTimeout(() => void finish(scoreRef.current), Math.max(0, endAt - Date.now()));
    return () => clearTimeout(t);
  }, [endAt, over, finish]);

  function onResult(o: PuzzleOutcome) {
    if (!puzzle || over) return;
    const all = [...results, { id: puzzle.id, solved: o.solved, rating: puzzle.rating }];
    setResults(all);
    void recordAttempt({ id: puzzle.id, t: Date.now(), solved: o.solved, rating: puzzle.rating, mode: "rush", themes: puzzle.themes });
    const id = run.current;
    if (all.filter((r) => !r.solved).length >= 3) return void setTimeout(() => void finish(all.filter((r) => r.solved).length), 900);
    setTimeout(() => { if (id === run.current) void load(all.length, id); }, o.solved ? 500 : 1300);
  }

  const err = metaError ?? error;
  if (over) {
    return (
      <section className="panel narrow empty-state rush-over" data-testid="rush-over">
        <h2>{strikes >= 3 ? "Three strikes" : "Time!"}</h2>
        <div className="big-rating">{score}</div>
        <p className="muted">{over.best ? `A new best for ${minutes} minutes!` : "puzzles solved"}</p>
        <div className="rush-marks">{results.map((r, i) => <span key={i} className={r.solved ? "ok" : "bad"} title={`${r.rating}`}>{r.solved ? "✓" : "✗"}</span>)}</div>
        <div className="row">
          <button onClick={() => navigate("puzzles")}>Back to puzzles</button>
          <button className="primary" onClick={start}>Play again</button>
        </div>
      </section>
    );
  }
  return (
    <>
      <div className="rush-bar">
        <RushClock endAt={endAt} minutes={minutes} />
        <span className="rush-score" data-testid="rush-score">{score}</span>
        <span className="rush-strikes" aria-label={`${strikes} of 3 wrong`}>
          {[0, 1, 2].map((i) => <span key={i} className={i < strikes ? "bad" : ""}>✗</span>)}
        </span>
      </div>
      {err ? <p className="error">{err}</p>
        : !puzzle ? <div className="center muted"><span className="spinner" /></div>
        : <PuzzlePlayer key={puzzle.id} puzzle={puzzle} rush onResult={onResult} />}
    </>
  );
}
