import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { getEngine } from "../engine/engine";
import type { GameRecord } from "../db";
import { formatScore, negate, winChance } from "../engine/score";
import { Badge, LABEL_META, LABEL_ORDER } from "../components/Badge";
import { EvalBar } from "../components/EvalBar";
import { EvalGraph } from "../components/EvalGraph";
import { GameBoard, type BoardArrow } from "../components/GameBoard";
import { MoveStrip } from "../components/MoveStrip";
import { ReviewMoveList } from "../components/ReviewMoveList";
import { SpeakButton } from "../components/SpeakButton";
import { goBack } from "../lib/router";
import type { ParsedGame } from "../lib/pgn";
import { playMove } from "../lib/sound";
import { classifyMoves, labelCounts, positionValue } from "../review/classify";
import { bookInfo } from "../review/openings";
import { alternatives, explainMove, playLine, type LineStep } from "../review/explain";
import { REVIEW_SETTINGS } from "../review/settings";
import type { StoredReview } from "../review/types";
import { reviewQueue } from "../review/queue";
import { useReview } from "../review/useReview";
import { noteActivity } from "../progress/activity";

const ARROW_BEST = "rgba(129, 182, 76, 0.9)";
const ARROW_ALT = "rgba(91, 139, 176, 0.85)";
const SHOW_LINE_FOR = new Set(["inaccuracy", "mistake", "miss", "blunder"]);

export function ReviewScreen({ gameId, startPly }: { gameId: string; startPly?: number }) {
  const r = useReview(gameId);
  // Opening a review counts as practice for the streak.
  useEffect(() => { void noteActivity(); }, []);
  // The background review queue waits while this screen uses the engine.
  const analysing = r.kind === "analysing";
  useEffect(() => {
    if (!analysing) return;
    reviewQueue.hold();
    return () => reviewQueue.release();
  }, [analysing]);
  if (r.kind === "loading") return <div className="center muted" aria-busy="true"><span className="spinner" /> Loading game…</div>;
  if (r.kind === "error")
    return (
      <section className="panel narrow">
        <h2>Can't open this game</h2>
        <p className="error">{r.message}</p>
        <button onClick={() => goBack("games")}>← Back</button>
      </section>
    );
  if (r.kind === "analysing") return <LiveAnalysis r={r} />;
  if (r.kind === "idle") {
    return (
      <section className="panel narrow analysing">
        <GameHeader game={r.game} parsed={r.parsed} />
        <p className="muted">This game hasn't been reviewed yet.</p>
        <button className="primary" onClick={r.start}>Review this game</button>
      </section>
    );
  }
  return <ReviewView game={r.game} parsed={r.parsed} review={r.review} startPly={startPly} />;
}

/**
 * The game plays out on the board as the engine works through it: each position appears when
 * it's analysed, the bar shows the engine's current view, and badges fill in as moves are labelled.
 */
function LiveAnalysis({ r }: { r: Extract<ReturnType<typeof useReview>, { kind: "analysing" }> }) {
  const { game, parsed, positions, searching, openings } = r;
  const orientation = game.userColor === "b" ? "black" : "white";
  // Show the position being searched now; before the first result, the start position.
  const at = Math.min(searching?.index ?? positions.length, parsed.plies.length);
  const fen = at === 0 ? parsed.startFen : parsed.plies[at - 1].fenAfter;
  const ply = at > 0 ? parsed.plies[at - 1] : null;

  // Moves are labelled once the positions before and after them are done.
  const moves = useMemo(() => {
    if (positions.length < 2) return [];
    const bookPlies = openings ? bookInfo(openings, parsed.plies.map((p) => p.fenAfter)).bookPlies : 0;
    return classifyMoves({ plies: parsed.plies.slice(0, positions.length - 1), positions, bookPlies });
  }, [positions, parsed, openings]);
  const label = ply ? moves[ply.ply - 1]?.label : undefined;

  // The bar follows the engine live while it searches, then settles on the finished result.
  const turn = fen.split(" ")[1] as "w" | "b";
  const lines = searching?.lines ?? positions[at]?.lines;
  const bar = lines?.[0] ? { score: turn === "w" ? lines[0].score : negate(lines[0].score), depth: lines[0].depth, best: null, final: false } : null;
  const thinking = lines?.[0] ? playLine(fen, lines[0].pv.slice(0, 1))[0] : undefined;
  const pct = Math.round((r.done / r.total) * 100);
  const moveNo = Math.max(1, Math.ceil(at / 2));

  return (
    <div className="review live" data-testid="live-analysis">
      <div className="review-top">
        <div className="explain">
          <div className="explain-head">
            <span className="spinner" />
            <strong>Analysing move {moveNo} of {Math.ceil(parsed.plies.length / 2)}</strong>
            <span className="eval-chip">{bar ? formatScore(bar.score) : "…"}</span>
          </div>
          <div className="progress" role="progressbar" aria-label="Analysis progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${pct}%` }} /></div>
          <p className="muted small">{game.white.username} vs {game.black.username}{lines?.[0] ? ` · depth ${lines[0].depth}` : ""}. Stockfish runs on your phone; nothing is uploaded.</p>
        </div>
      </div>
      <div className="review-board">
        <BoardPlayer game={game} side={orientation === "white" ? "b" : "w"} />
        <div className="board-wrap">
          <EvalBar ev={bar} orientation={orientation} />
          <GameBoard id="live" fen={fen} orientation={orientation}
            lastMove={ply ? { from: ply.from, to: ply.to, label } : null}
            arrows={thinking ? [{ from: thinking.from, to: thinking.to, color: "rgba(129, 182, 76, 0.55)" }] : []} />
        </div>
        <BoardPlayer game={game} side={orientation === "white" ? "w" : "b"} />
      </div>
      <MoveStrip
        items={parsed.plies.map((p, i) => ({ key: p.ply, san: p.san, color: p.color, label: moves[i]?.label, no: Number(p.fenBefore.split(" ")[5]) }))}
        current={at} onSelect={() => {}} onPrev={() => {}} onNext={() => {}} atStart atEnd variant="game" />
      <div className="review-list">
        <ReviewMoveList plies={parsed.plies} moves={moves} current={at} onSelect={() => {}} />
      </div>
      <div className="review-actions single">
        <button onClick={r.cancel}>Cancel</button>
      </div>
    </div>
  );
}

function GameHeader({ game, parsed }: { game: GameRecord; parsed: ParsedGame }) {
  const h = parsed.headers;
  return (
    <div className="side-head">
      <button className="link" onClick={() => goBack("games")}>← Games</button>
      <h2>{game.white.username} vs {game.black.username}</h2>
      <p className="muted small">{[h.Result && h.Result !== "*" ? h.Result : null, game.opening].filter(Boolean).join(" · ")}</p>
    </div>
  );
}

/**
 * A line shown on the board. `whiteAt[i]` is White's chance after i moves of it, when known.
 * A "try" is a line the viewer plays themselves, with Stockfish answering each of their moves.
 */
type Line = {
  title: string; steps: LineStep[]; index: number; startFen: string; whiteAt: (i: number) => number; playing: boolean;
  try?: { values: number[]; thinking: boolean; verdict: string | null };
};

/** Retry state: the board shown, tries so far, and what was said about the last try. */
type Retry = { fen: string; tries: number; status: "ask" | "thinking" | "found"; msg: string | null };

/** How long Stockfish thinks before it answers a move tried in a review. */
const TRY_REPLY_MS = 350;

const stepUci = (st: LineStep) => st.from + st.to;
const moveSound = (st: LineStep) => playMove(st.idea?.includes("heckmate") ? "end" : st.san.includes("+") ? "check" : st.san.includes("x") ? "capture" : "move");

/** White's chance after the line's first i moves, carried forward from the last known value. */
function tryWhiteAt(values: number[], i: number) {
  for (let k = Math.min(i, values.length - 1); k >= 0; k--) if (values[k] !== undefined) return values[k];
  return 0.5;
}

/** A plain judgement of a tried move from the mover's loss in winning chance. */
function tryVerdict(san: string, loss: number) {
  const l = REVIEW_SETTINGS.loss;
  if (loss < l.excellent) return `${san} is as good as the best move.`;
  if (loss < l.good) return `${san} is a good move, close to the best.`;
  if (loss < l.inaccuracy) return `${san} is an inaccuracy: there was better.`;
  if (loss < l.mistake) return `${san} is a mistake: it gives away part of the advantage.`;
  return `${san} is a blunder: it throws a lot away.`;
}

/** Time between moves when a line plays itself. */
const LINE_STEP_MS = 1200;

function ReviewView({ game, parsed, review, startPly }: { game: GameRecord; parsed: ParsedGame; review: StoredReview; startPly?: number }) {
  const opensAt = startPly !== undefined && startPly >= 0 && startPly <= parsed.plies.length ? startPly : null;
  const [mode, setMode] = useState<"summary" | "moves">(opensAt !== null ? "moves" : "summary");
  const [ply, setPly] = useState(opensAt ?? 0);
  const [line, setLine] = useState<Line | null>(null);
  /** Retry: back to the position before a slip, to find a better move myself. */
  const [retry, setRetry] = useState<Retry | null>(null);
  const [orientation, setOrientation] = useState<"white" | "black">(game.userColor === "b" ? "black" : "white");
  const n = parsed.plies.length;

  // White's chance at every position, for the graph and the bar.
  const whiteValues = useMemo(
    () => review.positions.map((p) => (p.fen.split(" ")[1] === "w" ? positionValue(p) : 1 - positionValue(p))),
    [review],
  );

  const move = ply > 0 ? parsed.plies[ply - 1] : null;
  const result = ply > 0 ? review.moves[ply - 1] : null;
  const before = ply > 0 ? review.positions[ply - 1] : null;
  const after = review.positions[ply];

  const go = useCallback((to: number) => {
    const t = Math.max(0, Math.min(n, to));
    if (t === ply + 1) {
      const m = parsed.plies[t - 1];
      playMove(m.san.includes("#") ? "end" : m.san.includes("+") ? "check" : m.flags.capture ? "capture" : "move");
    }
    setLine(null);
    setRetry(null);
    setPly(t);
  }, [n, ply, parsed]);

  // Stepping by hand stops the line playing itself.
  const stepLine = useCallback((to: number, auto = false) => {
    setLine((l) => {
      if (!l) return l;
      const t = Math.max(0, Math.min(l.steps.length, to));
      if (t === l.index + 1) {
        const s = l.steps[t - 1];
        playMove(s.idea?.includes("heckmate") ? "end" : s.san.includes("+") ? "check" : s.san.includes("x") ? "capture" : "move");
      }
      return { ...l, index: t, playing: auto && t < l.steps.length };
    });
  }, []);

  // A line opens playing itself, so the viewer just watches what should have been played.
  useEffect(() => {
    if (!line?.playing) return;
    const t = setTimeout(() => stepLine(line.index + 1, true), line.index === 0 ? 600 : LINE_STEP_MS);
    return () => clearTimeout(t);
  }, [line, stepLine]);
  // Trying my own move: play it on the board, and Stockfish answers. A move that's the game's
  // (or the line's) next move just steps forward instead.
  const onBoardMove = useCallback((uci: string): boolean => {
    if (line?.try?.thinking) return false;
    const curFen = line ? (line.index === 0 ? line.startFen : line.steps[line.index - 1].fenAfter) : review.positions[ply].fen;
    if (!line) {
      const g = parsed.plies[ply];
      if (g && (g.uci === uci || (g.uci.length === 4 && g.uci === uci.slice(0, 4)))) { go(ply + 1); return true; }
    } else {
      const nx = line.steps[line.index];
      if (nx && stepUci(nx) === uci.slice(0, 4)) { stepLine(line.index + 1); return true; }
    }
    const step = playLine(curFen, [uci])[0];
    if (!step) return false;
    moveSound(step);
    const base = line ? line.steps.slice(0, line.index) : [];
    const values = Array.from({ length: base.length + 1 }, (_, i) => (line ? line.whiteAt(i) : whiteValues[ply]));
    const end = new Chess(step.fenAfter);
    const over = end.isGameOver();
    setLine({
      title: "Your try", steps: [...base, step], index: base.length + 1, startFen: line ? line.startFen : curFen,
      whiteAt: (i) => tryWhiteAt(values, i), playing: false,
      try: { values, thinking: !over, verdict: over ? (end.isCheckmate() ? `${step.san}: checkmate!` : `${step.san}: that's a draw.`) : null },
    });
    return true;
  }, [line, ply, parsed, review, whiteValues, go, stepLine]);

  // Stockfish answers a tried move quickly, at full strength.
  const tryFen = line?.try?.thinking ? line.steps[line.index - 1].fenAfter : null;
  useEffect(() => {
    if (!tryFen) return;
    const c = new AbortController();
    void getEngine().analyse(tryFen, { movetime: TRY_REPLY_MS, multipv: 1, signal: c.signal }).then((res) => {
      if (c.signal.aborted || res.cancelled) return;
      const turn = tryFen.split(" ")[1];
      const score = res.lines[0]?.score;
      const reply = res.bestmove && res.bestmove !== "(none)" ? playLine(tryFen, [res.bestmove]) : [];
      if (reply[0]) moveSound(reply[0]);
      setLine((l) => {
        if (!l?.try?.thinking || l.steps[l.index - 1]?.fenAfter !== tryFen) return l;
        const values = [...l.try.values];
        const white = score ? (turn === "w" ? winChance(score) : 1 - winChance(score)) : tryWhiteAt(values, l.index - 1);
        // The mover is the side that just played: compare their chance before and after.
        const before = tryWhiteAt(values, l.index - 1);
        const loss = turn === "b" ? before - white : white - before;
        values[l.index] = white;
        if (reply[0]) values[l.index + 1] = white;
        const tried = l.steps[l.index - 1];
        return {
          ...l, steps: [...l.steps.slice(0, l.index), ...reply], index: l.index + reply.length,
          whiteAt: (i) => tryWhiteAt(values, i),
          try: { values, thinking: false, verdict: tryVerdict(tried.san, Math.max(0, loss)) },
        };
      });
    });
    return () => c.abort();
  }, [tryFen]);

  // While I try moves, background reviews wait, so Stockfish answers at once.
  const trying = !!line?.try;
  useEffect(() => {
    if (!trying) return;
    reviewQueue.hold();
    return () => reviewQueue.release();
  }, [trying]);

  function startRetry() {
    if (!before) return;
    setLine(null);
    setRetry({ fen: before.fen, tries: 0, status: "ask", msg: null });
  }

  // A tried move is judged by the stored engine lines when it's one of them, else by a quick search.
  const onRetryMove = useCallback((uci: string): boolean | "wrong" => {
    if (!retry || !before || !move || !result || retry.status === "thinking" || retry.status === "found") return false;
    const step = playLine(before.fen, [uci])[0];
    if (!step) return false;
    if (uci.slice(0, 4) === move.uci.slice(0, 4)) {
      setRetry({ ...retry, tries: retry.tries + 1, status: "ask", msg: `${move.san} is the move from the game. Look for a better one.` });
      return "wrong";
    }
    moveSound(step);
    const known = before.lines.find((l) => l.pv[0] === uci);
    if (known) {
      judgeRetry(step, winChance(known.score));
      return true;
    }
    const end = new Chess(step.fenAfter);
    if (end.isGameOver()) {
      judgeRetry(step, end.isCheckmate() ? 1 : 0.5);
      return true;
    }
    setRetry({ ...retry, fen: step.fenAfter, status: "thinking", msg: null });
    void getEngine().analyse(step.fenAfter, { movetime: TRY_REPLY_MS, multipv: 1 }).then((res) => {
      const sc = res.lines[0]?.score;
      judgeRetry(step, sc ? 1 - winChance(sc) : result.after);
    });
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retry, before, move, result]);

  /** `value`: the mover's chance after the tried move. */
  function judgeRetry(step: LineStep, value: number) {
    if (!result || !before || !move) return;
    const loss = Math.max(0, result.before - value);
    const l = REVIEW_SETTINGS.loss;
    setRetry((r) => {
      if (!r) return r;
      if (loss <= l.good) {
        return { ...r, fen: step.fenAfter, status: "found", tries: r.tries + 1,
          msg: loss <= l.excellent ? `${step.san}! That's as good as the best move.` : `${step.san} is a good move, much better than ${move.san}.` };
      }
      const better = value > result.after + 0.02;
      return { ...r, fen: before.fen, status: "ask", tries: r.tries + 1,
        msg: better ? `${step.san} is better than ${move.san}, but there's still more. Try again.` : `${step.san} isn't better. Try again.` };
    });
  }

  const toggleLinePlay = () => setLine((l) => l && ({ ...l, playing: !l.playing, index: !l.playing && l.index === l.steps.length ? 0 : l.index }));

  useEffect(() => {
    if (mode !== "moves") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const cur = line ? line.index : ply;
      const step = line ? stepLine : go;
      const max = line ? line.steps.length : n;
      const map: Record<string, () => void> = {
        ArrowLeft: () => step(cur - 1), ArrowRight: () => step(cur + 1),
        Home: () => step(0), End: () => step(max),
        Escape: () => { setLine(null); setRetry(null); },
      };
      if (map[e.key]) { e.preventDefault(); map[e.key](); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, line, ply, n, go, stepLine]);

  const sentence = move && result && before ? explainMove(move, result, before, after) : null;
  const retrying = !!retry;

  // Arrows: green for the best move, up to two other good moves in blue. Never more than three.
  const alts = useMemo(
    () => (before && result?.best ? alternatives(before, REVIEW_SETTINGS.loss.good, winChance, move?.uci) : []),
    [before, result, move],
  );

  const arrows: BoardArrow[] = useMemo(() => {
    if (retrying) return [];
    // Inside a line: one arrow for the line's next move, so it's clear what comes next.
    if (line) {
      const next = line.steps[line.index];
      return next ? [{ from: next.from, to: next.to, color: ARROW_BEST }] : [];
    }
    if (!before || !result?.best || result.label === "book" || result.label === "forced") return [];
    const out: BoardArrow[] = [];
    const best = before.lines[0] ? playLine(before.fen, before.lines[0].pv.slice(0, 1))[0] : undefined;
    if (best) out.push({ from: best.from, to: best.to, color: ARROW_BEST });
    for (const a of alts) out.push({ from: a.steps[0].from, to: a.steps[0].to, color: ARROW_ALT });
    return out.slice(0, 3);
  }, [line, before, result, alts, retrying]);

  function openBestLine() {
    if (!before?.lines[0]) return;
    // The engine's score for its line holds along the whole line.
    const v = winChance(before.lines[0].score);
    const white = before.fen.split(" ")[1] === "w" ? v : 1 - v;
    setLine({ title: "Best line", steps: playLine(before.fen, before.lines[0].pv), index: 0, startFen: before.fen, whiteAt: (i) => (i === 0 ? whiteValues[ply - 1] : white), playing: true });
  }
  function openAltLine(i: number) {
    const a = alts[i];
    if (!before || !a) return;
    const white = before.fen.split(" ")[1] === "w" ? a.value : 1 - a.value;
    setLine({ title: `${a.steps[0].san} instead`, steps: a.steps, index: 0, startFen: before.fen, whiteAt: (k) => (k === 0 ? whiteValues[ply - 1] : white), playing: true });
  }
  function openPlayedLine() {
    if (!before) return;
    const len = Math.max(4, before.lines[0]?.pv.length ?? 6);
    const steps = playLine(before.fen, parsed.plies.slice(ply - 1, ply - 1 + len).map((p) => p.uci));
    setLine({ title: "What was played", steps, index: 0, startFen: before.fen, whiteAt: (i) => whiteValues[Math.min(n, ply - 1 + i)], playing: true });
  }

  if (mode === "summary") {
    return (
      <Summary game={game} parsed={parsed} review={review} whiteValues={whiteValues}
        onStart={(at) => { setPly(at); setMode("moves"); }} />
    );
  }

  const fen = retry ? retry.fen : line ? (line.index === 0 ? line.startFen : line.steps[line.index - 1].fenAfter) : after.fen;
  const lineStep = line && line.index > 0 ? line.steps[line.index - 1] : null;
  const lastMove = retry ? null : line ? (lineStep ? { from: lineStep.from, to: lineStep.to } : null)
    : move && result ? { from: move.from, to: move.to, label: result.label } : null;
  const barValue = line ? line.whiteAt(line.index) : whiteValues[ply];

  const bar = line ? barFromWhite(barValue) : barFrom(barValue, review, ply);
  const evalText = ("result" in bar && bar.result) || formatScore(bar.score);

  return (
    <div className="review" data-testid="review">
      {/* 1. Explanation on top, like a coach's note above the board. */}
      <div className="review-top">
        {retry && move ? (
          <div className="explain retry-card" data-testid="retry-panel">
            <div className="explain-head">
              <strong>Retry: find a better move than {move.san}</strong>
              {retry.tries > 0 && <span className="eval-chip">Try {retry.tries}</span>}
            </div>
            <p aria-live="polite" className={retry.status === "found" ? "retry-found" : ""}>
              {retry.status === "thinking" ? <><span className="spinner" /> Checking your move…</> : retry.msg ?? "Play the move you think is best."}
            </p>
            <div className="row">
              {retry.status === "found" ? <button onClick={() => setRetry(null)}>Back to the game</button> : <button onClick={() => { setRetry(null); openBestLine(); }}>Show the best move</button>}
            </div>
          </div>
        ) : line ? (
          <div className="explain line-card" data-testid="line-panel">
            <div className="explain-head">
              <strong>{line.title}</strong>
              <span className="eval-chip">{evalText}</span>
              <button className="icon line-play" onClick={toggleLinePlay}
                aria-label={line.playing ? "Pause line" : line.index === line.steps.length ? "Replay line" : "Play line"}>
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="currentColor" d={line.playing ? "M7 5h3.5v14H7zm6.5 0H17v14h-3.5z" : line.index === line.steps.length ? "M12 5a7 7 0 1 1-6.6 4.7l1.9.6A5 5 0 1 0 12 7v3L7.5 6 12 2z" : "M8 5v14l11-7z"} />
                </svg>
              </button>
            </div>
            {line.try && (
              <p className="try-note" aria-live="polite">
                {line.try.thinking ? <><span className="spinner" /> Stockfish is replying…</> : line.try.verdict}
              </p>
            )}
            <p className="line-idea" aria-live="polite">
              {lineStep ? <><strong>{lineStep.san}</strong>{lineStep.idea ? `: ${lineStep.idea}.` : "."}</> : <span className="muted">{line.playing ? "Watch the line…" : "Press Next to play the line move by move."}</span>}
            </p>
            <button className="link" onClick={() => setLine(null)}>Resume at move {Math.ceil(ply / 2)} →</button>
          </div>
        ) : result && sentence ? (
          <div className="explain" data-testid="explanation" style={{ borderColor: LABEL_META[result.label].color }}>
            <div className="explain-head">
              <Badge label={result.label} size={26} title={false} />
              <strong style={{ color: LABEL_META[result.label].color }}>{LABEL_META[result.label].name}</strong>
              <span className="eval-chip">{evalText}</span>
              <SpeakButton text={sentence} />
            </div>
            <p>{sentence}</p>
            {alts.length > 0 && (
              <ul className="alts">
                {alts.map((a, i) => (
                  <li key={a.steps[0].san}>
                    <button className="alt-link" onClick={() => openAltLine(i)}>
                      <span className="dot" style={{ background: ARROW_ALT }} />
                      <span><strong>{a.steps[0].san}</strong> was also good{a.steps[0].idea ? `: ${a.steps[0].idea.toLowerCase()}` : ""}. <span className="see">See line →</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="explain">
            <div className="explain-head"><strong>{game.white.username} vs {game.black.username}</strong><span className="eval-chip">{evalText}</span></div>
            <p className="muted">Press Next to go through the game move by move, or play a move on the board to try your own idea.</p>
          </div>
        )}
      </div>

      {/* 2. The board, as wide as the screen. */}
      <div className="review-board">
        <BoardPlayer game={game} side={orientation === "white" ? "b" : "w"} accuracy={review.accuracy[orientation === "white" ? "b" : "w"]} />
        <div className="board-wrap">
          <EvalBar ev={bar} orientation={orientation} />
          <GameBoard id="review" fen={fen} orientation={orientation} lastMove={lastMove} arrows={arrows}
            onMove={retry ? (retry.status === "ask" ? onRetryMove : undefined) : line?.try?.thinking ? undefined : onBoardMove} />
        </div>
        <BoardPlayer game={game} side={orientation === "white" ? "w" : "b"} accuracy={review.accuracy[orientation === "white" ? "w" : "b"]} />
      </div>

      {/* 3. Moves run sideways under the board; inside a line, the line's moves. */}
      <MoveStrip
        items={line
          ? line.steps.map((st, i) => ({ key: i + 1, san: st.san, color: st.color, label: undefined, no: lineMoveNo(line, i) }))
          : parsed.plies.map((p, i) => ({ key: p.ply, san: p.san, color: p.color, label: review.moves[i]?.label, no: Number(p.fenBefore.split(" ")[5]) }))}
        current={line ? line.index : ply}
        onSelect={line ? stepLine : go}
        onPrev={() => (line ? stepLine(line.index - 1) : go(ply - 1))}
        onNext={() => (line ? stepLine(line.index + 1) : go(ply + 1))}
        atStart={line ? line.index === 0 : ply === 0}
        atEnd={line ? line.index === line.steps.length : ply === n}
        variant={line ? "line" : "game"}
      />

      {/* Wide screens also keep the full move list beside the board. */}
      <div className="review-list">
        <ReviewMoveList plies={parsed.plies} moves={review.moves} current={ply} onSelect={go} />
      </div>

      {/* 4. Actions within thumb reach, with a big Next. */}
      <div className="review-actions" role="toolbar" aria-label="Review actions">
        {line || retry ? (
          <button className="action" onClick={() => { setLine(null); setRetry(null); }}>
            <ActionIcon d="M11 5 4 12l7 7M4 12h16" />Resume
          </button>
        ) : (
          <>
            <button className={`action${result && SHOW_LINE_FOR.has(result.label) ? " hot" : ""}`} onClick={openBestLine} disabled={!result?.best} aria-label="Show best line">
              <ActionIcon d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z" />Best
            </button>
            <button className="action" onClick={openPlayedLine} disabled={!result?.best} aria-label="What was played">
              <ActionIcon d="M4 6h16M4 12h10M4 18h6" />Played
            </button>
          </>
        )}
        <button className={`action${result && SHOW_LINE_FOR.has(result.label) && !retry ? " hot" : ""}`} onClick={startRetry}
          disabled={!result || !SHOW_LINE_FOR.has(result.label) || !!retry || !!line} aria-label="Retry this move">
          <ActionIcon d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" />Retry
        </button>
        <button className="action" onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))} aria-label="Flip board">
          <ActionIcon d="M7 4v14M3 14l4 4 4-4M17 20V6M13 10l4-4 4 4" />Flip
        </button>
        <button className="primary next" onClick={() => (line ? stepLine(line.index + 1) : go(ply + 1))}
          disabled={line ? line.index === line.steps.length : ply === n} aria-label="Next move">
          Next
        </button>
      </div>
      <button className="link back-summary" onClick={() => setMode("summary")}>← Summary</button>
    </div>
  );
}

/** Name, rating and accuracy above and below the board (wide screens). */
function BoardPlayer({ game, side, accuracy }: { game: GameRecord; side: "w" | "b"; accuracy?: number | null }) {
  const p = side === "w" ? game.white : game.black;
  const you = game.userColor === side;
  return (
    <div className="board-player">
      <span className={`player-avatar ${side === "w" ? "white" : "black"}`} aria-hidden="true">{p.username[0]?.toUpperCase()}</span>
      <span className="name">{p.username}</span>
      {p.rating ? <span className="muted">({p.rating})</span> : null}
      {you && <span className="you-chip">You</span>}
      {accuracy != null && <span className="acc-chip" title="Accuracy">{accuracy.toFixed(1)}</span>}
    </div>
  );
}

function ActionIcon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function lineMoveNo(line: Line, i: number) {
  const startNo = Number(line.startFen.split(" ")[5]);
  const blackFirst = line.startFen.split(" ")[1] === "b";
  return startNo + Math.floor((i + (blackFirst ? 1 : 0)) / 2);
}

/** The eval bar's input, built from stored results (the review needs no live engine). */
function barFrom(white: number, review: StoredReview, ply: number) {
  const p = review.positions[ply];
  const turn = p.fen.split(" ")[1] as "w" | "b";
  const l = p.lines[0];
  if (!l) {
    const result = white === 1 ? "1-0" : white === 0 ? "0-1" : "1/2-1/2";
    return { score: { cp: 0 }, depth: 0, best: null, final: true, result } as const;
  }
  const score = turn === "w" ? l.score : l.score.mate !== undefined ? { mate: -l.score.mate } : { cp: -l.score.cp! };
  return { score, depth: l.depth, best: null, final: true };
}

/** Bar input from a winning chance alone (inside a line, where only the chance is known). */
function barFromWhite(white: number) {
  const cp = Math.round(Math.log(white / (1 - white)) / REVIEW_SETTINGS.winK);
  return { score: Number.isFinite(cp) ? { cp } : { mate: white > 0.5 ? 1 : -1 }, depth: 0, best: null, final: true };
}


function Summary({ game, parsed, review, whiteValues, onStart }: {
  game: GameRecord; parsed: ParsedGame; review: StoredReview; whiteValues: number[]; onStart: (ply: number) => void;
}) {
  const counts = labelCounts(parsed.plies, review.moves);
  const rows = LABEL_ORDER.filter((l) => counts.w[l] || counts.b[l]);
  const acc = (v: number | null) => (v === null ? "–" : v.toFixed(1));
  return (
    <section className="summary">
      <div className="panel">
        <GameHeader game={game} parsed={parsed} />
        <div className="acc-row">
          <div className="acc-card"><span className="swatch white" /> <span className="name">{game.white.username}</span><span className="acc">{acc(review.accuracy.w)}</span><span className="muted small">Accuracy</span></div>
          <div className="acc-card"><span className="swatch black" /> <span className="name">{game.black.username}</span><span className="acc">{acc(review.accuracy.b)}</span><span className="muted small">Accuracy</span></div>
        </div>
        <EvalGraph values={whiteValues} moves={review.moves} onSelect={(p) => onStart(Math.max(1, p))} />
        <p className="muted small">Tap the graph to jump to that move.</p>
      </div>
      <div className="panel">
        <table className="label-table">
          <thead><tr><th>{game.white.username}</th><th /><th>{game.black.username}</th></tr></thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l}>
                <td style={{ color: LABEL_META[l].color }}>{counts.w[l] ?? 0}</td>
                <td><span className="label-cell"><Badge label={l} size={22} /> {LABEL_META[l].name}</span></td>
                <td style={{ color: LABEL_META[l].color }}>{counts.b[l] ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="primary wide" onClick={() => onStart(1)}>Start review</button>
      </div>
    </section>
  );
}
