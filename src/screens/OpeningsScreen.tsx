import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useMemo, useState } from "react";
import { GameBoard } from "../components/GameBoard";
import { Icon } from "../components/Icon";
import { LineTrainer, lineMoves, moveLabels, type Deeper } from "../components/LineTrainer";
import { deeperLine, familySession } from "../openings/deeper";
import { useInsightsData } from "../insights/data";
import { collectSlips } from "../insights/patterns";
import { db, type Color, type GameRecord, type OpeningCard } from "../db";
import { goBack, navigate } from "../lib/router";
import { COURSES, courseLineId, type Course } from "../openings/courses";
import { families, loadOpeningLines } from "../openings/lines";
import { moveLabel, myOpenings, type MyOpening } from "../openings/mine";
import { backfillBook, recordLine } from "../openings/store";
import { bookMoves, loadOpenings, openingFamily, type OpeningIndex, type OpeningLine } from "../review/openings";

const sideName = (c: Color) => (c === "w" ? "White" : "Black");
const pct = (x: number) => `${Math.round(x * 100)}%`;

function useCards() {
  return useLiveQuery(() => db.openingCards.toArray(), []);
}

/** My games: synced for the connected username, plus pasted ones. Newest first. */
function useMyGames(): GameRecord[] | undefined {
  return useLiveQuery(async () => {
    const sync = await db.sync.get("sync");
    const owner = sync?.username.toLowerCase();
    return (await db.games.orderBy("endTime").reverse().toArray()).filter((g) => g.source === "paste" || g.owner === owner);
  }, []);
}

function useOpeningIndex() {
  const [index, setIndex] = useState<OpeningIndex | null>(null);
  useEffect(() => { loadOpenings().then(setIndex, () => setIndex(null)); }, []);
  return index;
}

/** Fill in where older games left book, once, in the background. */
function useBackfill(games: GameRecord[] | undefined, index: OpeningIndex | null) {
  const missing = games?.filter((g) => !g.book).length ?? 0;
  useEffect(() => {
    if (!games || !index || !missing) return;
    const signal = { cancelled: false };
    void backfillBook(games, index, signal);
    return () => { signal.cancelled = true; };
    // Run when the set of games changes, not on every update the backfill itself makes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, games?.length]);
  return missing;
}

function courseProgress(course: Course, cards: OpeningCard[] | undefined) {
  const now = Date.now();
  const mine = course.lines.map((_, i) => cards?.find((c) => c.id === courseLineId(course, i)));
  return { learned: mine.filter(Boolean).length, due: mine.filter((c) => c && c.due <= now).length };
}

/** The openings hub: lines due, the starter courses, my openings and browse. */
export function OpeningsScreen() {
  const cards = useCards();
  const games = useMyGames();
  const now = Date.now();
  const due = cards?.filter((c) => c.due <= now).length ?? 0;
  const mine = useMemo(() => (games ? myOpenings(games).slice(0, 3) : []), [games]);

  return (
    <section className="openings-hub">
      <h2 className="screen-title">Openings</h2>
      {due > 0 && (
        <button className="today-card" onClick={() => navigate("openings/learn/due")}>
          <span className="today-icon"><Icon name="review" size={26} /></span>
          <span className="menu-text">
            <strong>{due} line{due === 1 ? "" : "s"} to repeat today</strong>
            <span className="small">Spaced repetition keeps them fresh</span>
          </span>
          <span className="today-go">Start</span>
        </button>
      )}

      {(["w", "b"] as const).map((side) => (
        <div key={side} className="course-group">
          <h3 className="section-title">Starter openings as {sideName(side)}</h3>
          <div className="course-grid">
            {COURSES.filter((c) => c.side === side).map((c) => {
              const p = courseProgress(c, cards);
              return (
                <button key={c.id} className={`course-card side-${side}`} onClick={() => navigate(`openings/course/${c.id}`)}>
                  <strong>{c.title}</strong>
                  <span className="muted small">{p.learned ? `${p.learned} of ${c.lines.length} lines learned${p.due ? ` · ${p.due} due` : ""}` : `${c.lines.length} lines`}</span>
                  <span className="course-bar"><span style={{ width: pct(p.learned / c.lines.length) }} /></span>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <button className="menu-card" onClick={() => navigate("openings/mine")}>
        <span className="menu-icon" aria-hidden="true"><Icon name="pattern" size={28} /></span>
        <span className="menu-text">
          <strong>My openings</strong>
          <span className="muted small">{mine.length ? mine.map((m) => `${m.family} (${m.games})`).join(" · ") : "What you play, your score and where you leave book"}</span>
        </span>
        <span className="chev"><Icon name="arrow" /></span>
      </button>

      <button className="menu-card" onClick={() => navigate("openings/browse")}>
        <span className="menu-icon browse" aria-hidden="true"><Icon name="paste" size={28} /></span>
        <span className="menu-text">
          <strong>Browse all openings</strong>
          <span className="muted small">About 3,900 named lines. Search and step through any of them.</span>
        </span>
        <span className="chev"><Icon name="arrow" /></span>
      </button>
      <p className="muted small center-text">Opening names and lines from <a href="https://github.com/lichess-org/chess-openings">lichess-org/chess-openings</a>, CC0.</p>
    </section>
  );
}

export function CourseScreen({ id }: { id: string }) {
  const course = COURSES.find((c) => c.id === id);
  const cards = useCards();
  if (!course) return <p className="panel narrow">That opening isn't in the starter set.</p>;
  const now = Date.now();
  const p = courseProgress(course, cards);
  const todo = course.lines.length - p.learned + p.due;
  return (
    <section className="course">
      <span className={`side-chip side-${course.side}`}>Play as {sideName(course.side)}</span>
      <h2 className="screen-title">{course.title}</h2>
      <p>{course.intro}</p>
      <button className="primary big" onClick={() => navigate(`openings/learn/${course.id}`)}>
        {p.learned === 0 ? "Start learning" : todo ? `Learn ${todo} line${todo === 1 ? "" : "s"}` : "Practise again"}
      </button>
      <ol className="course-lines">
        {course.lines.map((l, i) => {
          const card = cards?.find((c) => c.id === courseLineId(course, i));
          const status = !card ? "New" : card.due <= now ? "Due" : `Next ${new Date(card.due).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
          return (
            <li key={i} className="panel">
              <div className="row-between">
                <strong>{l.name.split(": ").slice(1).join(": ") || l.name}</strong>
                <span className={`mini-chip ${card ? (card.due <= now ? "down" : "up") : ""}`}>{status}</span>
              </div>
              <p className="muted small">{moveLabels(lineMoves(l.moves)).join(" ")}</p>
              <p className="small">{l.idea}</p>
              <button className="link" onClick={() => navigate(`openings/learn/${course.id}/${i}`)}>{card ? "Practise this line" : "Learn this line"}</button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

interface SessionLine { id: string; moves: string; side: Color; name: string; idea?: string; isNew: boolean }

/** Find a longer book line, once the full list of named lines has loaded. */
function useFindDeeper() {
  const { lines } = useLines();
  return useMemo(() => (lines ? (m: string) => deeperLine(lines, m) : undefined), [lines]);
}

/** Lichess puzzles from the opening phase of games (any opening), for after a line. */
const OPENING_PUZZLES = { label: "Puzzles from the opening phase", go: () => navigate("puzzles/theme/opening") };

/** A learning session: due lines first, then new ones. `which` is a course id or "due". */
export function LearnScreen({ which, only }: { which: string; only?: number }) {
  const cards = useCards();
  const [queue, setQueue] = useState<SessionLine[] | null>(null);

  useEffect(() => {
    if (queue || !cards) return;
    const now = Date.now();
    const byId = new Map(cards.map((c) => [c.id, c]));
    if (which === "due") {
      setQueue(cards.filter((c) => c.due <= now).sort((a, b) => a.due - b.due)
        .map((c) => ({ id: c.id, moves: c.moves, side: c.side, name: c.name, idea: ideaFor(c.id), isNew: false })));
      return;
    }
    const course = COURSES.find((c) => c.id === which);
    if (!course) return setQueue([]);
    const all = course.lines.map((l, i) => ({ id: courseLineId(course, i), moves: l.moves, side: course.side, name: l.name, idea: l.idea, isNew: !byId.has(courseLineId(course, i)) }));
    if (only !== undefined) return setQueue(all.slice(only, only + 1));
    const dueLines = all.filter((l) => !l.isNew && byId.get(l.id)!.due <= now);
    const fresh = all.filter((l) => l.isNew);
    const rest = all.filter((l) => !l.isNew && byId.get(l.id)!.due > now);
    setQueue(dueLines.length || fresh.length ? [...dueLines, ...fresh] : rest);
  }, [cards, queue, which, only]);

  if (!queue) return <div className="center muted"><span className="spinner" /></div>;
  return <Session queue={queue} back={which === "due" ? "openings" : `openings/course/${which}`} />;
}

/** Learn the lines of any opening family as one side, for example from My openings. */
export function FamilyScreen({ family, side, through }: { family: string; side: Color; through?: string }) {
  const { lines, error } = useLines();
  const cards = useCards();
  const games = useMyGames();
  const [queue, setQueue] = useState<SessionLine[] | null>(null);
  useEffect(() => {
    if (queue || !lines || !cards || !games) return;
    const ids = new Set(cards.map((c) => c.id));
    const played = games.filter((g) => g.userColor === side && g.opening && openingFamily(g.opening) === family).map((g) => g.opening!);
    setQueue(familySession(lines, family, side, { played, through }).map((l) => {
      const id = `line:${side}:${l.moves}`;
      return { id, moves: l.moves, side, name: l.name, isNew: !ids.has(id) };
    }));
  }, [queue, lines, cards, games, family, side, through]);
  if (error) return <p className="error">{error}</p>;
  if (!queue) return <div className="center muted"><span className="spinner" /></div>;
  return <Session queue={queue} back="openings/mine" title={`${family} as ${sideName(side)}`} />;
}

/** Runs a queue of lines one after another, then shows how it went. */
function Session({ queue, back, title }: { queue: SessionLine[]; back: string; title?: string }) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<number[]>([]);
  const findDeeper = useFindDeeper();

  const done = useCallback((line: SessionLine, mistakes: number, deeper?: Deeper) => {
    if (deeper) {
      void recordLine(`line:${line.side}:${deeper.moves}`, { moves: deeper.moves, side: line.side, name: deeper.name }, mistakes);
      return;
    }
    void recordLine(line.id, { moves: line.moves, side: line.side, name: line.name }, mistakes);
    setResults((r) => [...r, mistakes]);
  }, []);

  if (index >= queue.length) {
    const clean = results.filter((m) => m === 0).length;
    return (
      <section className="panel narrow empty-state" data-testid="session-done">
        <h2>{queue.length ? "Session done" : "Nothing due"}</h2>
        <p className="muted">{queue.length ? `${clean} of ${results.length} line${results.length === 1 ? "" : "s"} without a slip. Lines come back when they need repeating.` : "Every line you've learned is fresh. Come back later, or learn a new opening."}</p>
        <div className="row">
          {queue.length > 0 && <button onClick={() => { setIndex(0); setResults([]); }}>Go again</button>}
          {queue.length > 0 && <button onClick={() => navigate("puzzles/theme/opening")}>Opening-phase puzzles</button>}
          <button className="primary" onClick={() => goBack(back)}>Done</button>
        </div>
      </section>
    );
  }
  const line = queue[index];
  return (
    <>
      <div className="row-between run-head">
        <span className="muted small">{title ? `${title} · ` : ""}{index + 1} of {queue.length}</span>
        <button className="link" onClick={() => goBack(back)}>Done</button>
      </div>
      <LineTrainer key={`${line.id}:${index}`} moves={line.moves} side={line.side} name={line.name} idea={line.idea}
        watchFirst={line.isNew} onDone={(m, d) => done(line, m, d)} findDeeper={findDeeper} puzzles={OPENING_PUZZLES}
        onNext={() => setIndex(index + 1)} nextLabel={index + 1 < queue.length ? "Next line" : "Finish"} />
    </>
  );
}

function ideaFor(id: string): string | undefined {
  const [courseId, i] = id.split(":");
  return COURSES.find((c) => c.id === courseId)?.lines[Number(i)]?.idea;
}

function useLines() {
  const [lines, setLines] = useState<OpeningLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { loadOpeningLines().then(setLines, (e: Error) => setError(e.message)); }, []);
  return { lines, error };
}

const QUERY_KEY = "chess254.openingQuery";

export function BrowseScreen() {
  const { lines, error } = useLines();
  const [query, setQuery] = useState(() => sessionStorage.getItem(QUERY_KEY) ?? "");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { sessionStorage.setItem(QUERY_KEY, query); }, [query]);
  const fams = useMemo(() => (lines ? families(lines, query) : []), [lines, query]);
  return (
    <section className="browse">
      <h2 className="screen-title">Browse openings</h2>
      <input type="search" className="search" placeholder="Search: Sicilian, Najdorf, B90, e4 c5…" aria-label="Search openings"
        value={query} onChange={(e) => setQuery(e.target.value)} />
      {error && <p className="error">{error}</p>}
      {!lines && !error && <div className="center muted"><span className="spinner" /></div>}
      {lines && !fams.length && <p className="muted">No opening matches "{query}".</p>}
      <ul className="family-list">
        {fams.slice(0, 80).map((f) => (
          <li key={f.name}>
            <button className="family" aria-expanded={open === f.name || fams.length === 1} onClick={() => setOpen(open === f.name ? null : f.name)}>
              <strong>{f.name}</strong><span className="muted small">{f.lines.length} line{f.lines.length === 1 ? "" : "s"}</span>
            </button>
            {(open === f.name || fams.length === 1) && (
              <ul className="line-list">
                {f.lines.slice(0, 150).map((i) => (
                  <li key={i}>
                    <button className="line-item" onClick={() => navigate(`openings/line/${i}`)}>
                      <span>{lines![i][1].split(": ").slice(1).join(": ") || lines![i][1]}</span>
                      <span className="muted small">{lines![i][0]} · {moveLabels(lineMoves(lines![i][2])).slice(0, 8).join(" ")}{lines![i][2].split(" ").length > 8 ? " …" : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Step through one named line on the board, then learn it as either side. */
export function LineScreen({ n }: { n: number }) {
  const { lines, error } = useLines();
  const line = lines?.[n];
  const steps = useMemo(() => (line ? lineMoves(line[2]) : []), [line]);
  const [ply, setPly] = useState<number | null>(null);
  const at = ply ?? steps.length;
  if (error) return <p className="error">{error}</p>;
  if (!lines) return <div className="center muted"><span className="spinner" /></div>;
  if (!line) return <p className="panel narrow">That line doesn't exist.</p>;
  const fen = at ? steps[at - 1].fenAfter : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const last = at ? steps[at - 1] : null;
  const labels = moveLabels(steps);
  return (
    <section className="line-view">
      <div className="practice-top">
        <span className="muted small">{line[0]}</span>
        <h2 className="screen-title line-name">{line[1]}</h2>
      </div>
      <div className="practice-board">
        <GameBoard id="line-view" fen={fen} orientation="white" lastMove={last ? { from: last.from, to: last.to } : null} />
      </div>
      <div className="step-row">
        <button aria-label="Start" onClick={() => setPly(0)} disabled={at === 0}>⏮</button>
        <button aria-label="Back" onClick={() => setPly(Math.max(0, at - 1))} disabled={at === 0}>◀</button>
        <button aria-label="Forward" onClick={() => setPly(Math.min(steps.length, at + 1))} disabled={at >= steps.length}>▶</button>
        <button aria-label="End" onClick={() => setPly(steps.length)} disabled={at >= steps.length}>⏭</button>
      </div>
      <div className="solution-line">
        {labels.map((l, i) => <button key={i} className={`line-chip ${i === at - 1 ? "current" : ""}`} onClick={() => setPly(i + 1)}>{l}</button>)}
      </div>
      <div className="practice-actions">
        <button onClick={() => navigate(`openings/train/${n}/w`)}>Learn as White</button>
        <button onClick={() => navigate(`openings/train/${n}/b`)}>Learn as Black</button>
      </div>
    </section>
  );
}

/** Learn a browsed line as one side. It's scheduled like the starter lines. */
export function TrainScreen({ n, side }: { n: number; side: Color }) {
  const { lines, error } = useLines();
  const cards = useCards();
  const line = lines?.[n];
  const findDeeper = useMemo(() => (lines ? (m: string) => deeperLine(lines, m) : undefined), [lines]);
  if (error) return <p className="error">{error}</p>;
  if (!line || !cards) return <div className="center muted"><span className="spinner" /></div>;
  const id = `line:${side}:${line[2]}`;
  const family = openingFamily(line[1]);
  return (
    <>
      <div className="row-between run-head">
        <span className="muted small">Playing {sideName(side)}</span>
        <button className="link" onClick={() => goBack(`openings/line/${n}`)}>Done</button>
      </div>
      <LineTrainer key={id} moves={line[2]} side={side} name={line[1]} watchFirst={!cards.some((c) => c.id === id)}
        onDone={(m, d) => void recordLine(d ? `line:${side}:${d.moves}` : id, d ? { moves: d.moves, side, name: d.name } : { moves: line[2], side, name: line[1] }, m)}
        findDeeper={findDeeper} puzzles={OPENING_PUZZLES}
        onNext={() => navigate(`openings/family/${encodeURIComponent(family)}/${side}`)} nextLabel={`More ${family} lines`} />
    </>
  );
}

export function MyOpeningsScreen() {
  const games = useMyGames();
  const index = useOpeningIndex();
  const missing = useBackfill(games, index);
  const [side, setSide] = useState<Color>("w");
  const list = useMemo(() => (games ? myOpenings(games) : null), [games]);
  const insights = useInsightsData();
  // My slips that make fair puzzles, counted by the opening of their game.
  const slipCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!insights) return m;
    const byId = new Map(insights.reviewed.map((r) => [r.game.id, r.game]));
    for (const sl of collectSlips(insights.reviewed)) {
      const g = byId.get(sl.gameId);
      if (!sl.puzzle || !g?.opening) continue;
      const k = `${g.userColor}:${openingFamily(g.opening)}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [insights]);
  if (!list) return <div className="center muted"><span className="spinner" /></div>;
  const shown = list.filter((o) => o.color === side);
  return (
    <section className="my-openings">
      <h2 className="screen-title">My openings</h2>
      <div className="chips" role="tablist">
        {(["w", "b"] as const).map((c) => (
          <button key={c} role="tab" aria-selected={side === c} className={`chip ${side === c ? "on" : ""}`} onClick={() => setSide(c)}>
            As {sideName(c)} ({list.filter((o) => o.color === c).reduce((n, o) => n + o.games, 0)})
          </button>
        ))}
      </div>
      {missing > 0 && index && <p className="muted small">Working out where {missing} older game{missing === 1 ? "" : "s"} left book…</p>}
      {!shown.length && <p className="muted panel">No games as {sideName(side)} yet. Connect chess.com or paste a game, and your openings appear here.</p>}
      {shown.map((o) => <OpeningCardView key={o.family} o={o} index={index} slips={slipCounts.get(`${o.color}:${o.family}`) ?? 0} />)}
    </section>
  );
}

function OpeningCardView({ o, index, slips }: { o: MyOpening; index: OpeningIndex | null; slips: number }) {
  const learn = (through?: string) => navigate(`openings/family/${encodeURIComponent(o.family)}/${o.color}${through ? `/${encodeURIComponent(through)}` : ""}`);
  const d = o.usualDeviation;
  const alts = d && index ? bookMoves(index, d.fen).filter((m) => m !== d.san) : [];
  const exits = o.leftByMe + o.leftByOpponent;
  return (
    <article className="panel my-opening" data-testid="my-opening">
      <div className="row-between">
        <strong>{o.family}</strong>
        <span className={`mini-chip ${o.score >= 0.5 ? "up" : "down"}`}>{pct(o.score)}</span>
      </div>
      <div className="wdl-bar" aria-label={`${o.record.win} won, ${o.record.draw} drawn, ${o.record.loss} lost`}>
        <span className="w" style={{ flex: o.record.win }} /><span className="d" style={{ flex: o.record.draw }} /><span className="l" style={{ flex: o.record.loss }} />
      </div>
      <p className="small">{o.games} game{o.games === 1 ? "" : "s"}: <b className="w">{o.record.win}</b> won, <b>{o.record.draw}</b> drawn, <b className="l">{o.record.loss}</b> lost</p>
      {o.variations.length > 1 && (
        <ul className="variations small">
          {o.variations.slice(0, 3).map((v) => <li key={v.name}>{v.name.split(": ").slice(1).join(": ") || "Main line"} <span className="muted">· {v.games}</span></li>)}
        </ul>
      )}
      {exits > 0 && (
        <p className="small" data-testid="book-exit">
          {o.leftByMe >= o.leftByOpponent ? `You leave book first in ${o.leftByMe} of ${exits} games` : `Your opponents leave book first in ${o.leftByOpponent} of ${exits} games`}
          {o.avgExitMove ? `, around move ${Math.round(o.avgExitMove)}.` : "."}
        </p>
      )}
      {d && (
        <p className="small deviation" data-testid="deviation">
          You usually play <b>{moveLabel(d.ply, d.san)}</b> here ({d.count} games){alts.length ? `; book moves are ${alts.slice(0, 3).join(", ")}.` : "."}{" "}
          <button className="link" onClick={() => navigate(`review/${encodeURIComponent(d.gameId)}/${d.ply}`)}>See it</button>
          {alts.length > 0 && <> · <button className="link" onClick={() => learn(d.fen)}>Learn the book moves here</button></>}
        </p>
      )}
      <div className="my-opening-actions">
        <button className="primary" onClick={() => learn()}>Learn this opening</button>
        {slips > 0 && <button onClick={() => navigate(`practice/${encodeURIComponent(`opening:${o.color}:${o.family}`)}`)}>{slips} puzzle{slips === 1 ? "" : "s"} from my games</button>}
      </div>
      {o.course && <button className="link" onClick={() => navigate(`openings/course/${o.course!.id}`)}>Learn the {o.course.title} →</button>}
    </article>
  );
}
