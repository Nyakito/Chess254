import { Chess } from "chess.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { GameBoard } from "./GameBoard";
import { playMove } from "../lib/sound";
import type { Color } from "../db";

export interface LineMove { san: string; uci: string; from: string; to: string; color: Color; fenAfter: string }

const START = new Chess().fen();
const REPLY_MS = 550;
const WATCH_MS = 1000;

export function lineMoves(moves: string): LineMove[] {
  const c = new Chess();
  const out: LineMove[] = [];
  for (const san of moves.split(" ").filter(Boolean)) {
    try {
      const m = c.move(san);
      out.push({ san: m.san, uci: m.lan, from: m.from, to: m.to, color: m.color, fenAfter: m.after });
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

function sound(san: string) {
  playMove(san.includes("+") ? "check" : san.includes("x") ? "capture" : "move");
}

interface Props {
  moves: string;
  side: Color;
  name: string;
  idea?: string;
  /** Start by watching the line play out (for a new line), or go straight to playing it. */
  watchFirst: boolean;
  /** Called once, after the first full run: how many wrong moves. */
  onDone: (mistakes: number) => void;
  onNext?: () => void;
  nextLabel?: string;
  progress?: string;
}

/**
 * Learn an opening line: I play my side, the app plays the other. A wrong move shows in red and
 * goes back, then the right move is shown and I play it. The first full run is what's scheduled.
 */
export function LineTrainer({ moves, side, name, idea, watchFirst, onDone, onNext, nextLabel = "Next line", progress }: Props) {
  const steps = useMemo(() => lineMoves(moves), [moves]);
  const [mode, setMode] = useState<"watch" | "play" | "done">(watchFirst ? "watch" : "play");
  const [played, setPlayed] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [showRight, setShowRight] = useState(false);
  const [watchPaused, setWatchPaused] = useState(false);
  const reported = useRef(false);

  const fen = played ? steps[played - 1].fenAfter : START;
  const last = played ? steps[played - 1] : null;
  const next = steps[played];
  const myTurn = mode === "play" && !!next && next.color === side;

  // Watching: the whole line plays itself.
  useEffect(() => {
    if (mode !== "watch" || watchPaused || played >= steps.length) return;
    const t = setTimeout(() => { setPlayed(played + 1); sound(steps[played].san); }, played === 0 ? 600 : WATCH_MS);
    return () => clearTimeout(t);
  }, [mode, played, steps, watchPaused]);

  // Playing: the other side's moves play themselves.
  useEffect(() => {
    if (mode !== "play") return;
    if (played >= steps.length) {
      setMode("done");
      if (!reported.current) { reported.current = true; onDone(mistakes); }
      return;
    }
    if (steps[played].color === side) return;
    const t = setTimeout(() => { setPlayed(played + 1); sound(steps[played].san); }, played === 0 ? 700 : REPLY_MS);
    return () => clearTimeout(t);
  }, [mode, played, steps, side, mistakes, onDone]);

  function onMove(uci: string): boolean | "wrong" {
    if (!myTurn || !next) return false;
    if (uci === next.uci) {
      setPlayed(played + 1);
      setShowRight(false);
      sound(next.san);
      return true;
    }
    if (!showRight) setMistakes(mistakes + 1);
    setShowRight(true);
    playMove("check");
    return "wrong";
  }

  function play() { setMode("play"); setPlayed(0); setShowRight(false); }

  const labels = moveLabels(steps);
  const myMoves = steps.filter((s) => s.color === side).length;

  return (
    <section className="practice line-trainer" data-testid="line-trainer">
      <div className="practice-top">
        {progress && <span className="muted small">{progress}</span>}
        <div className={`puzzle-card ${mode === "done" ? (mistakes ? "shown" : "solved") : showRight ? "wrong" : "solving"}`} aria-live="polite">
          <strong className="line-name">{name}</strong>
          {mode === "watch" && <p>{played < steps.length ? "Watch the line once." : "Now play it yourself."}</p>}
          {mode === "play" && (showRight && next
            ? <p>Not that one: the book move is <b>{next.san}</b>. Play it.</p>
            : <p>{myTurn ? `Your move as ${side === "w" ? "White" : "Black"}.` : played === 0 ? "Get ready…" : "…"}</p>)}
          {mode === "done" && <p data-testid="line-result">{mistakes === 0 ? `All ${myMoves} moves right. It comes back in a few days.` : `Done, with ${mistakes} slip${mistakes === 1 ? "" : "s"}. It comes back soon.`}</p>}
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
          <button onClick={() => setWatchPaused(!watchPaused)} disabled={played >= steps.length}>{watchPaused ? "Resume" : "Pause"}</button>
          <button className="primary next" onClick={play}>Play it</button>
        </>}
        {mode === "play" && <>
          <button onClick={() => { setMode("watch"); setPlayed(0); setShowRight(false); }}>Watch again</button>
          <button onClick={play} disabled={played === 0}>Redo</button>
        </>}
        {mode === "done" && <>
          <button onClick={play}>Redo</button>
          {onNext && <button className="primary next" onClick={onNext}>{nextLabel}</button>}
        </>}
      </div>

      <div className="solution-line" aria-label="Moves">
        {labels.map((l, i) => (
          <span key={i} className={`line-chip ${i === played - 1 ? "current" : ""} ${i < played || mode !== "play" ? "" : "hidden-move"}`}>
            {i < played || mode === "watch" || mode === "done" ? l : steps[i].color === "w" ? `${Math.floor(i / 2) + 1}.?` : "?"}
          </span>
        ))}
      </div>
    </section>
  );
}
