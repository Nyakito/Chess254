import { useCallback, useEffect, useMemo, useState } from "react";
import { Chessboard } from "react-chessboard";
import { EvalBar } from "../components/EvalBar";
import { MoveList } from "../components/MoveList";
import { useEval } from "../engine/useEval";
import { gameTitle, type ParsedGame } from "../lib/pgn";
import { playMove } from "../lib/sound";

const LAST_MOVE = { background: "rgba(255, 235, 59, 0.45)" };

/** Step through a game with the live evaluation bar. */
export function ViewerScreen({ game, onBack }: { game: ParsedGame; onBack: () => void }) {
  const [ply, setPly] = useState(0); // number of moves played on the board
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const n = game.plies.length;
  const fen = ply === 0 ? game.startFen : game.plies[ply - 1].fenAfter;
  const last = ply > 0 ? game.plies[ply - 1] : null;
  const ev = useEval(fen);

  const go = useCallback(
    (to: number) => {
      const target = Math.max(0, Math.min(n, to));
      if (target === ply + 1) {
        const m = game.plies[target - 1];
        playMove(target === n && game.ending ? "end" : m.san.includes("+") ? "check" : m.flags.capture ? "capture" : "move");
      }
      setPly(target);
    },
    [game, n, ply],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const keys: Record<string, () => void> = {
        ArrowLeft: () => go(ply - 1),
        ArrowRight: () => go(ply + 1),
        ArrowUp: () => go(0),
        ArrowDown: () => go(n),
        Home: () => go(0),
        End: () => go(n),
        f: () => setOrientation((o) => (o === "white" ? "black" : "white")),
      };
      const k = keys[e.key];
      if (k) {
        e.preventDefault();
        k();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, ply, n]);

  const squareStyles = useMemo(
    () => (last ? { [last.from]: LAST_MOVE, [last.to]: LAST_MOVE } : {}),
    [last],
  );

  const h = game.headers;
  const player = (side: "White" | "Black") => (
    <div className="player">
      <span className={`swatch ${side.toLowerCase()}`} />
      <span className="name">{h[side] && h[side] !== "?" ? h[side] : side}</span>
      {h[`${side}Elo`] && <span className="muted">({h[`${side}Elo`]})</span>}
    </div>
  );
  const top = orientation === "white" ? "Black" : "White";
  const bottom = orientation === "white" ? "White" : "Black";

  return (
    <div className="viewer">
      <div className="board-col">
        {player(top)}
        <div className="board-wrap">
          <EvalBar ev={ev} orientation={orientation} />
          <div className="board" data-testid="board" data-fen={fen}>
            <Chessboard
              options={{
                id: "viewer",
                position: fen,
                boardOrientation: orientation,
                allowDragging: false,
                squareStyles,
                darkSquareStyle: { backgroundColor: "var(--board-dark)" },
                lightSquareStyle: { backgroundColor: "var(--board-light)" },
                animationDurationInMs: 180,
              }}
            />
          </div>
        </div>
        {player(bottom)}
      </div>

      <aside className="side panel">
        <div className="side-head">
          <button className="link" onClick={onBack}>← Back</button>
          <h2 title={gameTitle(h)}>{gameTitle(h)}</h2>
        </div>
        <p className="muted small" data-testid="engine-status">
          {ev?.result ? resultText(game, ev.result) : ev ? `Depth ${ev.depth}${ev.final ? "" : "…"}` : "Engine thinking…"}
        </p>
        <MoveList plies={game.plies} current={ply} onSelect={go} />
        <div className="nav" role="toolbar" aria-label="Move navigation">
          <button onClick={() => go(0)} aria-label="First move" disabled={ply === 0}>⏮</button>
          <button onClick={() => go(ply - 1)} aria-label="Previous move" disabled={ply === 0}>◀</button>
          <button onClick={() => go(ply + 1)} aria-label="Next move" disabled={ply === n}>▶</button>
          <button onClick={() => go(n)} aria-label="Last move" disabled={ply === n}>⏭</button>
          <button onClick={() => setOrientation((o) => (o === "white" ? "black" : "white"))} aria-label="Flip board">⇅</button>
        </div>
      </aside>
    </div>
  );
}

function resultText(game: ParsedGame, r: string): string {
  if (r === "1/2-1/2") return game.ending === "stalemate" ? "Stalemate. Draw." : "Draw.";
  return r === "1-0" ? "Checkmate. White wins." : "Checkmate. Black wins.";
}
