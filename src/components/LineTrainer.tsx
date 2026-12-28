import { Chess } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { GameBoard } from "./GameBoard";
import { playMove } from "../lib/sound";
import type { Color } from "../db";

export interface LineMove { san: string; uci: string; from: string; to: string; color: Color; fenAfter: string; fenBefore: string }

const START = new Chess().fen();
const REPLY_MS = 550;
const WATCH_MS = 1000;
/** A clean stage moves on to the next one by itself after this long. */
const DEEPER_MS = 1400;
/** A new line is taught in stages: this many of my moves first, then this many more each time. */
export const STAGE_FIRST = 2;
export const STAGE_STEP = 2;
/** Questions in a quiz on a line. */
const QUIZ_SIZE = 6;

export function lineMoves(moves: string): LineMove[] {
  const c = new Chess();
  const out: LineMove[] = [];
  for (const san of moves.split(" ").filter(Boolean)) {
    try {
      const m = c.move(san);
      out.push({ san: m.san, uci: m.lan, from: m.from, to: m.to, color: m.color, fenAfter: m.after, fenBefore: m.before });
    } catch {
      break;
    }
  }
  return out;
}

/** "1.e4 e5 2.Nf3" style labels, one per move. */
export function moveLabels(steps: LineMove[]) {
  return steps.map((s, i) => (s.color === "w" ? `${Math.floor(i / 2) + 1}.${s.san}` : s.san));
}

/**
 * Where each stage ends, as a ply count: after my STAGE_FIRST-th move and the reply to it, then
 * STAGE_STEP more of my moves each stage, and the last stage ends at the end of the line.
 */
export function stageEnds(steps: LineMove[], side: Color): number[] {
  const mine = steps.flatMap((s, i) => (s.color === side ? [i] : []));
  const ends: number[] = [];
  for (let n = STAGE_FIRST; n < mine.length; n += STAGE_STEP) ends.push(Math.min(steps.length, mine[n - 1] + 2));
  ends.push(steps.length);
  return ends.filter((e, i) => i === 0 || e > ends[i - 1]);
}

function sound(san: string) {
  playMove(san.includes("+") ? "check" : san.includes("x") ? "capture" : "move");
}

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface Deeper { moves: string; name: string }

interface Props {
  moves: string;
  side: Color;
  name: string;
  idea?: string;
  /**
   * A new line: watch it, then learn it in stages that get longer after each clean run.
   * A line I already know: play it straight through.
   */
  watchFirst: boolean;
  /**
   * Called once for the line, after the first run through all of it: how many wrong moves.
   * Called again, with `deeper`, the first time each longer book line is played through.
   */
  onDone: (mistakes: number, deeper?: Deeper) => void;
  /** A longer book line that starts with these moves, to go deeper once the line is learned. */
  findDeeper?: (moves: string) => Deeper | null;
  /** Puzzles that fit this opening. */
  puzzles?: { label: string; go: () => void };
  onNext?: () => void;
  nextLabel?: string;
  progress?: string;
}

type Mode = "watch" | "play" | "stage" | "done" | "quiz";

/**
 * Learn an opening line: I play my side, the app plays the other. A wrong move shows in red and
 * goes back, then the right move is shown and I play it.
 *
 * A new line comes in stages: the first few moves, then a little deeper each time I get a stage
 * right, replaying from the start so the earlier moves stick. After a slip I choose: redo the
 * stage, carry on anyway, or take a quiz on the moves so far. At the end of the line it can go
 * on into a longer book line.
 */
export function LineTrainer({ moves: firstMoves, side, name: firstName, idea, watchFirst, onDone, findDeeper, puzzles, onNext, nextLabel = "Next line", progress }: Props) {
  const [moves, setMoves] = useState(firstMoves);
  const [name, setName] = useState(firstName);
  const steps = useMemo(() => lineMoves(moves), [moves]);
  // A line I know plays straight through; a new one, or new moves past it, come in stages.
  const staged = watchFirst || moves !== firstMoves;
  const ends = useMemo(() => (staged ? stageEnds(steps, side) : [steps.length]), [steps, side, staged]);
  const [stage, setStage] = useState(0);
  const target = ends[Math.min(stage, ends.length - 1)];
  /** Where the moves I haven't seen yet start, for watching only those. */
  const [seen, setSeen] = useState(0);
  const [mode, setMode] = useState<Mode>(watchFirst ? "watch" : "play");
  const [played, setPlayed] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [showRight, setShowRight] = useState(false);
  const [watchPaused, setWatchPaused] = useState(false);
  const reported = useRef<Set<string>>(new Set());
  /** Every slip since the line (or its deeper part) began: a Redo doesn't wipe them. */
  const slips = useRef(0);

  const fen = played ? steps[played - 1].fenAfter : START;
  const last = played ? steps[played - 1] : null;
  const next = steps[played];
  const myTurn = mode === "play" && !!next && next.color === side && played < target;
  const atLineEnd = target === steps.length;
  const deeper = useMemo(() => (mode === "done" && findDeeper ? findDeeper(moves) : null), [mode, findDeeper, moves]);

  // Watching: the stage's new moves play themselves.
  useEffect(() => {
    if (mode !== "watch" || watchPaused || played >= target) return;
    const t = setTimeout(() => { setPlayed(played + 1); sound(steps[played].san); }, played === seen ? 600 : WATCH_MS);
    return () => clearTimeout(t);
  }, [mode, played, steps, watchPaused, target, seen]);

  // Playing: the other side's moves play themselves, and the end of the stage is judged.
  useEffect(() => {
    if (mode !== "play") return;
    if (played >= target) {
      if (!atLineEnd) return setMode("stage");
      setMode("done");
      const key = moves;
      if (!reported.current.has(key)) {
        reported.current.add(key);
        // A new line is graded on its last, full run; a line I knew on every slip, Redo or not.
        onDone(staged ? mistakes : slips.current, moves === firstMoves ? undefined : { moves, name });
      }
      return;
    }
    if (steps[played].color === side) return;
    const t = setTimeout(() => { setPlayed(played + 1); sound(steps[played].san); }, played === 0 ? 700 : REPLY_MS);
    return () => clearTimeout(t);
  }, [mode, played, steps, side, mistakes, onDone, target, atLineEnd, moves, firstMoves, name, staged]);

  // A clean stage goes deeper by itself.
  useEffect(() => {
    if (mode !== "stage" || mistakes) return;
    const t = setTimeout(goDeeper, DEEPER_MS);
    return () => clearTimeout(t);
  });

  function onMove(uci: string): boolean | "wrong" {
    if (!myTurn || !next) return false;
    if (uci === next.uci) {
      setPlayed(played + 1);
      setShowRight(false);
      sound(next.san);
      return true;
    }
    if (!showRight) { setMistakes(mistakes + 1); slips.current++; }
    setShowRight(true);
    playMove("check");
    return "wrong";
  }

  /** Play the current stage again from the start. */
  function play() { setMode("play"); setPlayed(0); setShowRight(false); setMistakes(0); }
  /** On to the next stage: watch its new moves, then play from the start. */
  function goDeeper() {
    const nextStage = Math.min(stage + 1, ends.length - 1);
    setSeen(target);
    setStage(nextStage);
    setMistakes(0);
    setShowRight(false);
    setPlayed(target);
    setMode("watch");
  }
  /** Into a longer book line: its new moves become more stages. */
  function intoDeeper(d: Deeper) {
    const from = steps.length;
    slips.current = 0;
    setMoves(d.moves);
    setName(d.name);
    setStage(stageEnds(lineMoves(d.moves), side).findIndex((e) => e > from));
    setSeen(from);
    setPlayed(from);
    setMistakes(0);
    setShowRight(false);
    setMode("watch");
  }
  function watchAgain() { setMode("watch"); setSeen(0); setPlayed(0); setShowRight(false); }

  const graded = staged ? mistakes : slips.current;
  const labels = moveLabels(steps);
  const myMoves = steps.slice(0, target).filter((s) => s.color === side).length;
  const newMine = steps.slice(target, ends[stage + 1] ?? target).filter((s) => s.color === side).length;
  const stageText = ends.length > 1 ? `Stage ${stage + 1} of ${ends.length}` : null;

  if (mode === "quiz") {
    return <LineQuiz steps={steps.slice(0, target)} side={side} name={name}
      onExit={() => setMode(atLineEnd ? "done" : "stage")} />;
  }

  return (
    <section className="practice line-trainer" data-testid="line-trainer">
      <div className="practice-top">
        {(progress || stageText) && <span className="muted small">{[progress, stageText].filter(Boolean).join(" · ")}</span>}
        <div className={`puzzle-card ${mode === "done" || mode === "stage" ? (mistakes ? "shown" : "solved") : showRight ? "wrong" : "solving"}`} aria-live="polite">
          <strong className="line-name">{name}</strong>
          {mode === "watch" && <p>{played < target ? (seen ? "Watch the next moves." : "Watch the first moves.") : "Now play it yourself, from the start."}</p>}
          {mode === "play" && (showRight && next
            ? <p>Not that one: the book move is <b>{next.san}</b>. Play it.</p>
            : <p>{myTurn ? `Your move as ${side === "w" ? "White" : "Black"}.` : played === 0 ? "Get ready…" : "…"}</p>)}
          {mode === "stage" && <p data-testid="stage-result">{mistakes === 0
            ? `All ${myMoves} moves right. Going deeper: ${newMine} more move${newMine === 1 ? "" : "s"}…`
            : `${mistakes} slip${mistakes === 1 ? "" : "s"} in ${myMoves} moves. Redo the stage until it's clean, or carry on.`}</p>}
          {mode === "done" && <p data-testid="line-result">{graded === 0 ? `All ${myMoves} moves right. It comes back in a few days.` : `Done, with ${graded} slip${graded === 1 ? "" : "s"}. It comes back soon.`}</p>}
          {mode === "done" && deeper && <p className="small" data-testid="deeper">Go deeper: the book goes on {lineMoves(deeper.moves).length - steps.length} more moves, into the {deeper.name}.</p>}
          {idea && (mode !== "play" || played === 0) && <p className="muted small idea">{idea}</p>}
        </div>
      </div>

      <div className="practice-board">
        <GameBoard id="line" fen={fen} orientation={side === "w" ? "white" : "black"}
          lastMove={last ? { from: last.from, to: last.to } : null}
          arrows={showRight && next ? [{ from: next.from, to: next.to, color: "rgba(129, 182, 76, 0.85)" }] : []}
          hint={showRight && next ? next.from : null}
          onMove={myTurn ? onMove : undefined} />
      </div>

      <div className="practice-actions">
        {mode === "watch" && <>
          <button onClick={() => setWatchPaused(!watchPaused)} disabled={played >= target}>{watchPaused ? "Resume" : "Pause"}</button>
          <button className="primary next" onClick={play}>Play it</button>
        </>}
        {mode === "play" && <>
          <button onClick={watchAgain}>Watch again</button>
          <button onClick={play} disabled={played === 0}>Redo</button>
        </>}
        {mode === "stage" && <>
          <button className={mistakes ? "primary" : ""} onClick={play}>Redo</button>
          <button onClick={() => setMode("quiz")}>Quiz</button>
          <button className={mistakes ? "" : "primary next"} onClick={goDeeper}>{mistakes ? "Continue" : "Go deeper"}</button>
        </>}
        {mode === "done" && <>
          <button onClick={play}>Redo</button>
          <button onClick={() => setMode("quiz")}>Quiz</button>
          {deeper && <button className={onNext ? "" : "primary"} onClick={() => intoDeeper(deeper)}>Go deeper</button>}
          {onNext && <button className="primary next" onClick={onNext}>{nextLabel}</button>}
        </>}
      </div>
      {(mode === "stage" || mode === "done") && puzzles && (
        <button className="link" onClick={puzzles.go}>{puzzles.label} →</button>
      )}

      <div className="solution-line" aria-label="Moves">
        {labels.slice(0, Math.max(target, played)).map((l, i) => (
          <span key={i} className={`line-chip ${i === played - 1 ? "current" : ""} ${i < played || mode !== "play" ? "" : "hidden-move"}`}>
            {i < played || mode === "done" || mode === "stage" || (mode === "watch" && i < seen) ? l : steps[i].color === "w" ? `${Math.floor(i / 2) + 1}.?` : "?"}
          </span>
        ))}
        {target < steps.length && <span className="muted small">+{steps.length - target} more to learn</span>}
      </div>
    </section>
  );
}

/**
 * A quiz on a line: positions from it in random order, find my move. No moves play in between,
 * so each one is recalled from the position alone.
 */
export function LineQuiz({ steps, side, name, onExit }: { steps: LineMove[]; side: Color; name: string; onExit: () => void }) {
  const make = () => shuffle(steps.filter((s) => s.color === side)).slice(0, QUIZ_SIZE);
  const [qs, setQs] = useState(make);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [status, setStatus] = useState<"ask" | "wrong" | "right" | "shown">("ask");
  const q = qs[i];

  useEffect(() => {
    if (status !== "right") return;
    const t = setTimeout(() => { setI(i + 1); setStatus("ask"); }, 700);
    return () => clearTimeout(t);
  }, [status, i]);

  function onMove(uci: string): boolean | "wrong" {
    if (!q || status === "right") return false;
    if (uci === q.uci) {
      sound(q.san);
      if (status === "ask") setRight(right + 1);
      setStatus("right");
      return true;
    }
    playMove("check");
    setStatus(status === "ask" ? "wrong" : "shown");
    return "wrong";
  }

  if (!q) {
    return (
      <section className="panel narrow empty-state" data-testid="quiz-done">
        <h2>Quiz done</h2>
        <p>{right} of {qs.length} right first time{right === qs.length ? ". Well done." : "."}</p>
        <div className="row">
          <button onClick={() => { setQs(make()); setI(0); setRight(0); setStatus("ask"); }}>Again</button>
          <button className="primary" onClick={onExit}>Back to the line</button>
        </div>
      </section>
    );
  }
  const moveNo = Number(q.fenBefore.split(" ")[5]);
  return (
    <section className="practice line-trainer" data-testid="line-quiz">
      <div className="practice-top">
        <span className="muted small">Quiz · question {i + 1} of {qs.length}</span>
        <div className={`puzzle-card ${status === "right" ? "solved" : status === "ask" ? "solving" : "wrong"}`} aria-live="polite">
          <strong className="line-name">{name}</strong>
          {status === "ask" && <p>Move {moveNo}: what does {side === "w" ? "White" : "Black"} play here?</p>}
          {status === "wrong" && <p>Not that one. Try again.</p>}
          {status === "shown" && <p>In this line the move is <b>{q.san}</b>. Play it.</p>}
          {status === "right" && <p>Right: <b>{q.san}</b>.</p>}
        </div>
      </div>
      <div className="practice-board">
        <GameBoard id="quiz" fen={status === "right" ? q.fenAfter : q.fenBefore} orientation={side === "w" ? "white" : "black"}
          lastMove={status === "right" ? { from: q.from, to: q.to } : null}
          hint={status === "shown" ? q.from : null}
          arrows={status === "shown" ? [{ from: q.from, to: q.to, color: "rgba(129, 182, 76, 0.85)" }] : []}
          onMove={status === "right" ? undefined : onMove} />
      </div>
      <div className="practice-actions">
        <button onClick={() => setStatus("shown")} disabled={status === "shown" || status === "right"}>Show me</button>
        <button onClick={onExit}>Back to the line</button>
      </div>
    </section>
  );
}
