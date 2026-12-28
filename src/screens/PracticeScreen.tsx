import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { createEmptyCard, fsrs, Rating, type Grade } from "ts-fsrs";
import { Badge } from "../components/Badge";
import { GameBoard } from "../components/GameBoard";
import { db, type Drill } from "../db";
import { useInsightsData } from "../insights/data";
import { motifKey, motifName } from "../insights/motifs";
import { collectSlips, solves, type Slip } from "../insights/patterns";
import { formatDate } from "../lib/format";
import { navigate } from "../lib/router";
import { playMove } from "../lib/sound";
import { playLine, type LineStep } from "../review/explain";
import { openingFamily } from "../review/openings";
import { noteActivity } from "../progress/activity";

const scheduler = fsrs();

/** Record an attempt with spaced repetition: missed puzzles come back soon, solved ones later. */
async function grade(slip: Slip, rating: Grade) {
  const now = new Date();
  const old = await db.drills.get(slip.id);
  const card = old?.card ?? createEmptyCard(now);
  const next = scheduler.next(card, now, rating).card;
  const drill: Drill = {
    id: slip.id,
    card: next,
    due: new Date(next.due).getTime(),
    solved: (old?.solved ?? 0) + (rating === Rating.Again ? 0 : 1),
    failed: (old?.failed ?? 0) + (rating === Rating.Again ? 1 : 0),
  };
  await db.drills.put(drill);
  void noteActivity();
}

type Status = "solving" | "wrong" | "solved" | "shown";

/** `which`: a pattern key ("allowed:fork:n"), "due" for repeats, or "all". */
export function PracticeScreen({ which }: { which: string }) {
  const data = useInsightsData();
  const drills = useLiveQuery(() => db.drills.toArray(), []);
  // The set is fixed when the screen opens, so grading a puzzle doesn't reshuffle it.
  const [order, setOrder] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);

  const all = useMemo(() => (data ? collectSlips(data.reviewed).filter((s) => s.puzzle) : []), [data]);
  useEffect(() => {
    if (order || !data || !drills) return;
    const now = Date.now();
    const byId = new Map(drills.map((d) => [d.id, d]));
    const pool = all.filter((s) =>
      which === "due" ? (byId.get(s.id)?.due ?? 0) <= now
        : which.startsWith("opening:") ? inOpening(s, which)
        : which === "all" || `${s.kind}:${motifKey(s.motif)}` === which);
    // Due repeats first, then new ones, then the rest by when they're due.
    const rank = (s: Slip) => { const d = byId.get(s.id); return d ? (d.due <= now ? 0 : 2 + d.due / 1e15) : 1; };
    setOrder(pool.sort((a, b) => rank(a) - rank(b)).map((s) => s.id));
  }, [order, data, drills, all, which]);

  /** "opening:w:Italian Game": slips from games where I had White in that opening family. */
  function inOpening(s: Slip, key: string) {
    const [, color, ...fam] = key.split(":");
    const g = data!.reviewed.find((r) => r.game.id === s.gameId)?.game;
    return !!g?.opening && g.userColor === color && openingFamily(g.opening) === fam.join(":");
  }

  if (!data || !order) return <div className="center muted"><span className="spinner" /></div>;
  const slips = order.map((id) => all.find((s) => s.id === id)).filter((s): s is Slip => !!s);
  const title = which === "due" ? "Today's repeats" : which.startsWith("opening:") ? `Your slips in the ${which.split(":").slice(2).join(":")}` : which === "all" ? "Puzzles from your games" : titleFor(slips[0]);

  if (!slips.length || index >= slips.length) {
    return (
      <section className="panel narrow empty-state">
        <h2>{slips.length ? "Set complete" : "Nothing to practise here"}</h2>
        <p className="muted">{slips.length
          ? `You've done all ${slips.length}. Missed ones come back sooner; solved ones later.`
          : "Review more games, and puzzles from your mistakes will appear here."}</p>
        <div className="row">
          {slips.length > 0 && <button onClick={() => { setIndex(0); setOrder(null); }}>Go again</button>}
          <button className="primary" onClick={() => navigate("patterns")}>Back to patterns</button>
        </div>
      </section>
    );
  }
  return (
    <Puzzle key={slips[index].id} slip={slips[index]} title={title} n={index + 1} of={slips.length}
      opponent={data.reviewed.find((r) => r.game.id === slips[index].gameId)?.game}
      onNext={() => setIndex(index + 1)} />
  );
}

/** The move I found: the first step shown, or the engine's when its line is being played. */
function playLineSanAt(slip: Slip, steps: LineStep[]) {
  return steps[0]?.san ?? playLine(slip.fen, slip.line.slice(0, 1))[0]?.san ?? "";
}

function titleFor(s?: Slip) {
  if (!s) return "Practice";
  const name = motifName(s.motif, true);
  return s.kind === "missed" ? `Missed ${name}` : `${name[0].toUpperCase()}${name.slice(1)} against you`;
}

function Puzzle({ slip, title, n, of, opponent, onNext }: {
  slip: Slip; title: string; n: number; of: number;
  opponent?: { white: { username: string }; black: { username: string }; userColor: "w" | "b" };
  onNext: () => void;
}) {
  const [status, setStatus] = useState<Status>("solving");
  const [fen, setFen] = useState(slip.fen);
  const [last, setLast] = useState<{ from: string; to: string } | null>(null);
  const [hint, setHint] = useState(false);
  const [tries, setTries] = useState(0);
  const [steps, setSteps] = useState<LineStep[]>([]);
  // After "Redo", tries don't change the schedule again: the first try is what counts.
  const [redone, setRedone] = useState(false);
  const toMove = slip.fen.split(" ")[1] === "w" ? "white" : "black";
  const line = useMemo(() => playLine(slip.fen, slip.line.slice(0, 7)), [slip]);

  // After solving or showing, the rest of the line plays itself.
  useEffect(() => {
    if (status !== "solved" && status !== "shown") return;
    if (steps.length >= line.length) return;
    const t = setTimeout(() => {
      const s = line[steps.length];
      setSteps([...steps, s]);
      setFen(s.fenAfter);
      setLast({ from: s.from, to: s.to });
      playMove(s.san.includes("#") ? "end" : s.san.includes("+") ? "check" : s.san.includes("x") ? "capture" : "move");
    }, steps.length === 0 ? 450 : 900);
    return () => clearTimeout(t);
  }, [status, steps, line]);

  function redo() {
    setRedone(true); setStatus("solving"); setFen(slip.fen); setLast(null); setSteps([]); setHint(false);
  }

  function onMove(uci: string): boolean | "wrong" {
    if (status === "solved" || status === "shown") return false;
    if (solves(slip, uci)) {
      const s = playLine(slip.fen, [uci])[0];
      setFen(s.fenAfter);
      setLast({ from: s.from, to: s.to });
      // The engine's line carries on from its own move; another winning move (a different mate) ends here.
      setSteps(uci === slip.line[0] ? [s] : line);
      setStatus("solved");
      playMove(s.san.includes("#") ? "end" : "capture");
      if (!redone) void grade(slip, tries === 0 && !hint ? Rating.Good : Rating.Hard);
      return true;
    }
    setTries(tries + 1);
    setStatus("wrong");
    playMove("check");
    if (tries === 0 && !redone) void grade(slip, Rating.Again);
    // The piece goes where it was played, in red, then back by itself.
    return "wrong";
  }

  const who = opponent ? (opponent.userColor === "w" ? opponent.black.username : opponent.white.username) : null;
  const prompt = slip.kind === "missed"
    ? "You missed a winning move here. Find it."
    : `After your move, ${who ?? "your opponent"} had a winning reply. Find it.`;

  return (
    <section className="practice" data-testid="puzzle">
      <div className="practice-top">
        <div className="row-between">
          <span className="muted small">{title} · {n} of {of}</span>
          <button className="link" onClick={() => navigate("patterns")}>Done</button>
        </div>
        <div className={`puzzle-card ${status}`} aria-live="polite">
          {status === "solving" && <><strong>{toMove === "white" ? "White" : "Black"} to move</strong><p>{prompt}</p></>}
          {status === "wrong" && <><strong>Not that one</strong><p>Try again{hint ? "" : ", or take a hint"}.</p></>}
          {status === "solved" && <><strong>Solved{last ? `: ${playLineSanAt(slip, steps)}` : ""}</strong><p>{line[0]?.idea ? `${line[0].idea}. ` : ""}It's a {motifName(slip.motif)}{slip.kind === "allowed" ? ": watch for it before your move." : "."}</p></>}
          {status === "shown" && <><strong>The answer: {line[0]?.san}</strong><p>It's a {motifName(slip.motif)}. This one will come back soon.</p></>}
          {hint && status !== "solved" && status !== "shown" && <p className="muted small">Hint: look for a {motifName(slip.motif)}.</p>}
        </div>
      </div>

      <div className="practice-board">
        <GameBoard id="puzzle" fen={fen} orientation={toMove} lastMove={last}
          onMove={status === "solving" || status === "wrong" ? onMove : undefined}
          hint={hint && status !== "solved" && status !== "shown" ? line[0]?.from : null} />
      </div>

      <div className="practice-actions">
        {status === "solved" || status === "shown" ? (
          <>
            <button onClick={redo}>Redo</button>
            <button onClick={() => navigate(`review/${encodeURIComponent(slip.gameId)}/${slip.ply}`)}>See in game</button>
            <button className="primary next" onClick={onNext}>Next puzzle</button>
          </>
        ) : (
          <>
            <button onClick={() => setHint(true)} disabled={hint}>Hint</button>
            <button onClick={() => { setStatus("shown"); setSteps([]); setFen(slip.fen); setLast(null); if (tries === 0 && !redone) void grade(slip, Rating.Again); }}>Show answer</button>
          </>
        )}
      </div>
      <p className="muted small center-text">
        <Badge label={slip.label} size={16} /> From your game{who ? ` vs ${who}` : ""}, {formatDate(slip.endTime)}, move {Math.ceil(slip.ply / 2)}
      </p>
    </section>
  );
}
