import { Chess } from "chess.js";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getEngine, type SearchOptions } from "../engine/engine";
import { negate, type Score } from "../engine/score";
import type { Goal } from "../lessons/endgame";
import { judge, type Verdict } from "../lessons/judge";
import { playMove } from "../lib/sound";
import { reviewQueue } from "../review/queue";
import { GameBoard, type BoardArrow } from "./GameBoard";
import { noteActivity } from "../progress/activity";

const HINT_ARROW = "rgba(129, 182, 76, 0.9)";
/** A short pause before the engine's move, so it doesn't land the instant I let go. */
const MIN_REPLY_MS = 350;

interface Props {
  fen: string;
  /** The side I play. If the other side is to move, the engine starts. */
  me: "w" | "b";
  /** How the engine searches: a level for Play it out, full strength for lessons. */
  search: Pick<SearchOptions, "strength" | "nodes" | "movetime">;
  /** A lesson's goal. Without one, it's a free game that ends by the rules or by resigning. */
  goal?: Goal;
  /** The instruction above the board. */
  task?: ReactNode;
  /** Called once, when a lesson is passed. */
  onPassed?: () => void;
  /** Squares and arrows to show before the first move. */
  marks?: string[];
  arrows?: BoardArrow[];
  /** After a pass, a button for the next task. */
  next?: { label: string; go: () => void };
}

function sound(san: string) {
  playMove(san.includes("#") ? "end" : san.includes("+") ? "check" : san.includes("x") ? "capture" : "move");
}

function replay(fen: string, moves: string[]) {
  const c = new Chess(fen);
  for (const u of moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return c;
}

/** A free game's end by the rules, in words. */
function freeEnd(c: Chess, me: "w" | "b"): string | null {
  if (c.isCheckmate()) return c.turn() === me ? "Checkmate. Stockfish wins." : "Checkmate. You win!";
  if (c.isStalemate()) return "Stalemate: a draw.";
  if (c.isInsufficientMaterial()) return "Not enough pieces left to mate: a draw.";
  if (c.isThreefoldRepetition()) return "The same position three times: a draw.";
  if (c.isDraw()) return "Fifty moves without a capture or pawn move: a draw.";
  return null;
}

/**
 * A game against Stockfish from a set position. It holds the background review queue while
 * open, so the two never share the engine, and every search is cancelled when I leave, take
 * back or start again.
 */
export function EnginePlay({ fen, me, search, goal, task, onPassed, marks, arrows, next }: Props) {
  const [moves, setMoves] = useState<string[]>([]);
  const [verdict, setVerdict] = useState<Verdict>({ state: "playing" });
  const [resigned, setResigned] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [hint, setHint] = useState<BoardArrow | null>(null);
  const [hinting, setHinting] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const passedOnce = useRef(false);

  const game = useMemo(() => replay(fen, moves), [fen, moves]);
  const last = game.history({ verbose: true }).at(-1) ?? null;
  const startQueens = useMemo(() => new Chess(fen).board().flat().filter((p) => p?.color === me && p.type === "q").length, [fen, me]);
  const myMoves = game.history({ verbose: true }).filter((m) => m.color === me).length;
  const ended = goal ? verdict.state !== "playing" : resigned || freeEnd(game, me) !== null;
  const myTurn = game.turn() === me && !ended;

  useEffect(() => {
    reviewQueue.hold();
    return () => { ctrl.current?.abort(); reviewQueue.release(); };
  }, []);

  // The engine's turn: search, judge the position my move left, then reply.
  useEffect(() => {
    if (ended || game.turn() === me) return;
    const c = new AbortController();
    ctrl.current = c;
    setThinking(true);
    const started = Date.now();
    const at = moves.length;
    void getEngine().analyse(game.fen(), { ...search, multipv: 1, signal: c.signal }).then(async (r) => {
      if (r.cancelled || c.signal.aborted) return;
      const engineScore: Score | undefined = r.lines[0]?.score;
      if (goal) {
        const v = judge({ goal, me, game, score: engineScore ? negate(engineScore) : null, myMoves, startQueens });
        if (v.state !== "playing") { setThinking(false); setVerdict(v); return; }
      }
      if (!r.bestmove) { setThinking(false); return; }
      const wait = MIN_REPLY_MS - (Date.now() - started);
      if (wait > 0) await new Promise((res) => setTimeout(res, wait));
      if (c.signal.aborted) return;
      setThinking(false);
      setMoves((m) => (m.length === at ? [...m, r.bestmove!] : m));
    });
    return () => c.abort();
    // `game` follows from `moves`; the rest don't change during a game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves, ended]);

  // After the engine's move: has the game ended by the rules (I'm mated, or a draw)?
  useEffect(() => {
    if (!goal || verdict.state !== "playing" || game.turn() !== me) return;
    const v = judge({ goal, me, game, score: null, myMoves, startQueens });
    if (v.state !== "playing") setVerdict(v);
  }, [game, goal, me, myMoves, startQueens, verdict.state]);

  useEffect(() => {
    if (verdict.state === "passed" && !passedOnce.current) {
      passedOnce.current = true;
      playMove("end");
      onPassed?.();
    }
  }, [verdict, onPassed]);

  // Sound for each new move.
  const lastCount = useRef(0);
  useEffect(() => {
    if (moves.length > lastCount.current && last) sound(last.san);
    lastCount.current = moves.length;
  }, [moves.length, last]);

  function onMove(uci: string): boolean {
    if (!myTurn || thinking) return false;
    try {
      game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      return false;
    }
    setHint(null);
    setMoves([...moves, uci]);
    void noteActivity();
    return true;
  }

  function stop() {
    ctrl.current?.abort();
    setThinking(false); setHinting(false); setHint(null);
  }

  function restart() {
    stop();
    setMoves([]); setVerdict({ state: "playing" }); setResigned(false);
  }

  /** Take back my last move and the reply to it. */
  function takeBack() {
    stop();
    const h = replay(fen, moves).history({ verbose: true });
    let n = moves.length;
    while (n > 0 && h[n - 1].color !== me) n--;
    if (n > 0) n--;
    setMoves(moves.slice(0, n)); setVerdict({ state: "playing" }); setResigned(false);
  }

  async function showHint() {
    if (!myTurn || hinting) return;
    setHinting(true);
    const c = new AbortController();
    ctrl.current = c;
    const r = await getEngine().analyse(game.fen(), { nodes: 300_000, multipv: 1, signal: c.signal });
    setHinting(false);
    const b = r.bestmove;
    if (!r.cancelled && b) setHint({ from: b.slice(0, 2), to: b.slice(2, 4), color: HINT_ARROW });
  }

  const freeResult = !goal ? (resigned ? "You resigned. Stockfish wins." : freeEnd(game, me)) : null;
  const status = goal
    ? verdict.state === "passed" ? <><strong>Passed!</strong><p>{verdict.why}</p></>
      : verdict.state === "failed" ? <><strong>Not this time</strong><p>{verdict.why} Take back your move, or start again.</p></>
      : <>{task}<p className="muted small">{thinking ? "Stockfish is thinking…" : myTurn ? (moves.length ? "Your move." : "You move first.") : "…"}</p></>
    : freeResult ? <><strong>Game over</strong><p>{freeResult}</p></>
      : <>{task}<p className="muted small">{thinking ? "Stockfish is thinking…" : "Your move."}</p></>;
  const cardClass = verdict.state === "passed" ? "solved" : verdict.state === "failed" ? "wrong" : freeResult ? "shown" : "solving";

  return (
    <section className="practice" data-testid="engine-play" data-state={goal ? verdict.state : freeResult ? "over" : "playing"}>
      <div className={`puzzle-card ${cardClass}`} aria-live="polite">{status}</div>
      <div className="practice-board">
        <GameBoard id="engine-play" fen={game.fen()} orientation={me === "w" ? "white" : "black"}
          lastMove={last ? { from: last.from, to: last.to } : null}
          onMove={myTurn && !thinking ? onMove : undefined}
          marks={moves.length === 0 ? marks : undefined}
          arrows={hint ? [hint] : moves.length === 0 ? arrows : []} />
      </div>
      <div className="practice-actions">
        {verdict.state === "passed" ? (
          <>
            <button onClick={restart}>Play again</button>
            {next && <button className="primary next" onClick={next.go}>{next.label}</button>}
          </>
        ) : ended ? (
          <>
            <button onClick={takeBack} disabled={!myMoves}>Take back</button>
            <button className="primary" onClick={restart}>Start again</button>
            {next && verdict.state === "failed" && <button onClick={next.go}>Skip</button>}
          </>
        ) : (
          <>
            <button onClick={takeBack} disabled={thinking || !myMoves}>Take back</button>
            <button onClick={() => void showHint()} disabled={!myTurn || thinking || hinting}>{hinting ? "Thinking…" : "Hint"}</button>
            {goal ? <button onClick={restart} disabled={!moves.length}>Restart</button>
              : <button onClick={() => { stop(); setResigned(true); }} disabled={!moves.length}>Resign</button>}
          </>
        )}
      </div>
    </section>
  );
}
