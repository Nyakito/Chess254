import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GameBoard, WRONG_MS } from "./GameBoard";
import { playMove } from "../lib/sound";
import { playLine, type LineStep } from "../review/explain";
import { checkMove, solverColor, themeName, type Puzzle } from "../puzzles/puzzles";

export type PuzzleOutcome = { solved: boolean; hint: boolean };
type Status = "intro" | "solving" | "wrong" | "solved" | "shown";

const FIRST_MOVE_MS = 700;
const REPLY_MS = 450;
const LINE_STEP_MS = 900;

function sound(san: string) {
  playMove(san.includes("#") ? "end" : san.includes("+") ? "check" : san.includes("x") ? "capture" : "move");
}

interface Props {
  puzzle: Puzzle;
  /** Rush has no hint or solution buttons, and a wrong move ends the puzzle. */
  rush?: boolean;
  /** Called once, as soon as the result is known: at the first wrong move, or at the end. */
  onResult: (o: PuzzleOutcome) => void;
  onNext?: () => void;
  /** Shown above the board, under the status card. */
  info?: ReactNode;
  /** After the puzzle: e.g. the rating change. */
  resultNote?: ReactNode;
}

/**
 * A Lichess-style puzzle: the opponent's move plays itself, then I find every move of the
 * solution and the opponent's replies play themselves. Any checkmate counts as solving it.
 */
export function PuzzlePlayer({ puzzle, rush, onResult, onNext, info, resultNote }: Props) {
  const steps = useMemo(() => playLine(puzzle.fen, puzzle.moves), [puzzle]);
  const me = solverColor(puzzle);
  const [played, setPlayed] = useState<LineStep[]>([]);
  const [status, setStatus] = useState<Status>("intro");
  const [hint, setHint] = useState(false);
  const [failed, setFailed] = useState(false);
  /** For "full solution": which position of the solution is on the board, or null for live. */
  const [view, setView] = useState<number | null>(null);
  const reported = useRef(false);
  const redone = useRef(false);

  const fen = view !== null ? (view === 0 ? puzzle.fen : steps[view - 1].fenAfter) : (played.at(-1)?.fenAfter ?? puzzle.fen);
  const lastStep = view !== null ? (view > 0 ? steps[view - 1] : null) : played.at(-1) ?? null;
  const done = status === "solved" || status === "shown";

  function report(o: PuzzleOutcome) {
    if (reported.current) return;
    reported.current = true;
    onResult(o);
  }

  // The opponent's first move plays itself.
  useEffect(() => {
    if (status !== "intro") return;
    const t = setTimeout(() => {
      if (!steps[0]) return;
      setPlayed([steps[0]]);
      sound(steps[0].san);
      setStatus("solving");
    }, FIRST_MOVE_MS);
    return () => clearTimeout(t);
  }, [status, steps]);

  // "Show solution": the rest of the solution plays itself.
  useEffect(() => {
    if (status !== "shown" || played.length >= steps.length) return;
    const t = setTimeout(() => {
      const s = steps[played.length];
      setPlayed([...played, s]);
      sound(s.san);
    }, played.length % 2 === 1 ? WRONG_MS + 200 : LINE_STEP_MS);
    return () => clearTimeout(t);
  }, [status, played, steps]);

  // "Replay": step through the full solution from the start.
  const [replaying, setReplaying] = useState(false);
  useEffect(() => {
    if (!replaying || view === null) return;
    if (view >= steps.length) return void setReplaying(false);
    const t = setTimeout(() => { setView(view + 1); sound(steps[view].san); }, view === 0 ? 500 : LINE_STEP_MS);
    return () => clearTimeout(t);
  }, [replaying, view, steps]);

  function onMove(uci: string): boolean | "wrong" {
    if (status !== "solving" && status !== "wrong") return false;
    const i = played.length;
    const before = played.at(-1)?.fenAfter ?? puzzle.fen;
    const verdict = checkMove(puzzle, before, i, uci);
    if (verdict === "wrong") {
      playMove("check");
      if (navigator.vibrate) navigator.vibrate(60);
      setFailed(true);
      // The piece goes where it was played, in red, then back by itself.
      if (rush) {
        report({ solved: false, hint });
        setStatus("shown");
        return "wrong";
      }
      setStatus("wrong");
      report({ solved: false, hint });
      return "wrong";
    }
    const mine = verdict === "right" ? steps[i] : playLine(before, [uci])[0];
    const now = [...played, mine];
    setPlayed(now);
    sound(mine.san);
    setHint(false);
    // A different checkmate ends the puzzle there; otherwise the opponent replies.
    if (verdict === "mate" || now.length >= steps.length) {
      setStatus("solved");
      report({ solved: !failed && !hint, hint });
      return true;
    }
    setStatus("solving");
    setTimeout(() => {
      setPlayed((p) => (p.length === now.length ? [...now, steps[now.length]] : p));
      sound(steps[now.length].san);
    }, REPLY_MS);
    return true;
  }

  /** Start the puzzle again. The first try is what counts for the rating. */
  function redo() {
    redone.current = true;
    setPlayed([]); setStatus("intro"); setHint(false); setFailed(false); setView(null); setReplaying(false);
  }

  function showSolution() {
    report({ solved: false, hint });
    // Go back to my last right position, then let the solution play.
    setPlayed(played.filter((_, i) => i < steps.length && played[i].san === steps[i].san));
    setStatus("shown");
  }

  const toMove = me === "w" ? "White" : "Black";
  // Move numbers as in the game: the FEN's move counter, from the move after the opponent's first.
  const firstNo = Number(puzzle.fen.split(" ")[5]) || 1;
  const solutionSan = steps.slice(1).map((s, i) => {
    const no = firstNo + Math.floor((i + 1 + (steps[0]?.color === "b" ? 1 : 0)) / 2);
    return (s.color === "w" ? `${no}. ` : i === 0 ? `${no}… ` : "") + s.san;
  });
  const myTurn = status === "solving" && played.length % 2 === 1;

  return (
    <section className="practice" data-testid="puzzle" data-puzzle={puzzle.id}>
      <div className="practice-top">
        <div className={`puzzle-card ${status === "intro" ? "solving" : status}`} aria-live="polite">
          {status === "intro" && <><strong>{toMove} to move</strong><p>Watch your opponent's move.</p></>}
          {status === "solving" && <><strong>{toMove} to move</strong><p>{myTurn ? (played.length > 1 ? "Good. Keep going." : "Find the best move.") : "…"}</p></>}
          {status === "wrong" && <><strong>Not that one</strong><p>Try again{hint ? "" : ", take a hint"} or see the solution.</p></>}
          {status === "solved" && <><strong>{failed || hint ? "Solved, with help" : "Solved!"}</strong><p>{reported.current && !failed && !hint && redone.current ? "Solved again. Your first try is what counts for your rating." : solvedNote(puzzle, failed, hint)}</p></>}
          {status === "shown" && <><strong>{rush ? "Missed" : "The solution"}</strong><p>{steps[1]?.san} was the move.</p></>}
          {hint && !done && <p className="muted small">Hint: move the ringed piece.</p>}
          {resultNote && done && <div className="puzzle-note">{resultNote}</div>}
        </div>
        {info}
      </div>

      <div className="practice-board">
        <GameBoard id="lichess-puzzle" fen={fen} orientation={me === "w" ? "white" : "black"}
          lastMove={lastStep ? { from: lastStep.from, to: lastStep.to } : null}
          onMove={view === null && (status === "solving" || status === "wrong") && played.length % 2 === 1 ? onMove : undefined}
          hint={hint && !done ? steps[played.length]?.from : null} />
      </div>

      {!rush && (
        <div className="practice-actions">
          {done ? (
            <>
              <button onClick={redo}>Redo</button>
              <button onClick={() => { setView(0); setReplaying(true); }}>{replaying ? "Replaying…" : "Replay"}</button>
              {onNext && <button className="primary next" onClick={onNext}>Next puzzle</button>}
            </>
          ) : (
            <>
              <button onClick={() => setHint(true)} disabled={hint || !myTurn && status !== "wrong"}>Hint</button>
              <button onClick={showSolution} disabled={!myTurn && status !== "wrong"}>Show solution</button>
            </>
          )}
        </div>
      )}

      {done && !rush && (
        <div className="solution-line" aria-label="Full solution">
          <button className={`line-chip ${view === 0 ? "current" : ""}`} onClick={() => { setReplaying(false); setView(0); }}>Start</button>
          {solutionSan.map((san, i) => (
            <button key={i} className={`line-chip ${view === i + 2 ? "current" : ""}`} onClick={() => { setReplaying(false); setView(i + 2); }}>{san}</button>
          ))}
          <span className="muted small">Puzzle {puzzle.rating} · {puzzle.themes.filter((t) => !["short", "long", "veryLong", "crushing", "advantage", "equality", "oneMove"].includes(t)).slice(0, 3).map(themeName).join(", ")}</span>
        </div>
      )}
    </section>
  );
}

function solvedNote(p: Puzzle, failed: boolean, hint: boolean) {
  if (failed) return "You got there in the end. It counts as a miss for your rating.";
  if (hint) return "With a hint, it counts as a miss for your rating.";
  const mate = p.themes.find((t) => t.startsWith("mateIn"));
  return mate ? `${themeName(mate)}.` : "Every move found.";
}
