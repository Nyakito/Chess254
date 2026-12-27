import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Chess, type Square } from "chess.js";
import { Chessboard } from "react-chessboard";
import type { Label } from "../review/types";
import { Badge, LABEL_META } from "./Badge";

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
}

interface Props {
  id: string;
  fen: string;
  orientation: "white" | "black";
  /** The move just played, coloured by its label (or plain yellow without one). */
  lastMove?: { from: string; to: string; label?: Label } | null;
  arrows?: BoardArrow[];
  /**
   * Makes the board playable: drag or tap a piece, then a square. Return false to refuse the
   * move, or "wrong" to show it in red where it was played before it goes back by itself.
   */
  onMove?: (uci: string) => boolean | "wrong";
  /** Squares to ring, for a hint. */
  hint?: string | null;
  /** Squares a lesson points at, tinted blue. */
  marks?: string[];
}

const PLAIN = "rgba(255, 235, 59, 0.45)";
const MARK = "rgba(74, 144, 226, 0.5)";
const WRONG = "rgba(250, 65, 45, 0.6)";
/** How long a wrong move stays on the board before going back. */
export const WRONG_MS = 700;
/** A tap that moves the finger less than this is a tap, not a drag: on phones fingers wobble. */
const DRAG_DISTANCE = 8;

const PIECE_NAME: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

/**
 * react-chessboard draws each piece as a role="button" with no name, so a screen reader can only
 * say "button". Name each one ("White knight on f3") from the position, again whenever the
 * board redraws.
 */
function useNamedPieces(fen: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let board: ReturnType<Chess["board"]> | null = null;
    try { board = new Chess(fen).board(); } catch { return; }
    const name = () => {
      for (const p of el.querySelectorAll<HTMLElement>('[role="button"]')) {
        const sq = p.closest<HTMLElement>("[data-square]")?.dataset.square;
        if (!sq) continue;
        const piece = board![8 - Number(sq[1])][sq.charCodeAt(0) - 97];
        const label = piece ? `${piece.color === "w" ? "White" : "Black"} ${PIECE_NAME[piece.type]} on ${sq}` : null;
        if (label && p.getAttribute("aria-label") !== label) p.setAttribute("aria-label", label);
      }
    };
    name();
    const mo = new MutationObserver(name);
    mo.observe(el, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [fen]);
  return ref;
}

/** Hex colour with alpha, for tinting squares in a label's colour. */
function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** The review board, read-only unless `onMove` is given. All boards share the theme set in styles.css. */
export const GameBoard = memo(function GameBoard({ id, fen: fenProp, orientation, lastMove: lastProp, arrows = [], onMove: onMoveProp, hint, marks }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  // A wrong move, shown in red for a moment.
  const [wrong, setWrong] = useState<{ fen: string; from: string; to: string } | null>(null);
  useEffect(() => {
    if (!wrong) return;
    const t = setTimeout(() => setWrong(null), WRONG_MS);
    return () => clearTimeout(t);
  }, [wrong]);
  useEffect(() => setWrong(null), [fenProp]);
  const fen = wrong?.fen ?? fenProp;
  const boardRef = useNamedPieces(fen);
  const onMove = wrong ? undefined : onMoveProp;
  const lastMove = wrong ? null : lastProp;
  const legal = useMemo(() => {
    if (!onMove) return null;
    try {
      return new Chess(fen).moves({ verbose: true });
    } catch {
      return [];
    }
  }, [fen, onMove]);
  const targets = useMemo(() => new Set(selected && legal ? legal.filter((m) => m.from === selected).map((m) => m.to) : []), [selected, legal]);
  const captureTargets = useMemo(() => new Set(selected && legal ? legal.filter((m) => m.from === selected && m.captured).map((m) => m.to) : []), [selected, legal]);

  function tryMove(from: string, to: string): boolean {
    const m = legal?.find((x) => x.from === from && x.to === to);
    setSelected(null);
    if (!m || !onMove) return false;
    // Promotions become a queen; that's the right choice in nearly every puzzle.
    const verdict = onMove(from + to + (m.promotion ? "q" : ""));
    if (verdict === "wrong") {
      setWrong({ fen: m.after, from, to });
      return true;
    }
    return verdict;
  }
  function onSquareClick({ square }: { square: string }) {
    if (!legal) return;
    if (selected && targets.has(square as Square)) return void tryMove(selected, square);
    setSelected(legal.some((m) => m.from === square) && selected !== square ? square : null);
  }
  const squareStyles = useMemo<Record<string, CSSProperties>>(() => {
    if (wrong) return { [wrong.from]: { background: WRONG }, [wrong.to]: { background: WRONG } };
    if (!lastMove) return {};
    const bg = lastMove.label ? tint(LABEL_META[lastMove.label].color, 0.5) : PLAIN;
    return { [lastMove.from]: { background: bg }, [lastMove.to]: { background: bg } };
  }, [lastMove, wrong]);

  const badgeSquare = lastMove?.label ? lastMove.to : null;
  const label = lastMove?.label;

  return (
    <div ref={boardRef} className={`board${wrong ? " wrong-move" : ""}`} data-testid="board" data-fen={fen}>
      <Chessboard
        options={{
          id,
          position: fen,
          boardOrientation: orientation,
          allowDragging: !!onMove,
          dragActivationDistance: DRAG_DISTANCE,
          canDragPiece: ({ square }) => !!legal?.some((m) => m.from === square),
          onPieceDrop: ({ sourceSquare, targetSquare }) => (targetSquare ? tryMove(sourceSquare, targetSquare) : false),
          onSquareClick,
          arrows: arrows.slice(0, 3).map((a) => ({ startSquare: a.from, endSquare: a.to, color: a.color })),
          darkSquareStyle: { backgroundColor: "var(--board-dark)" },
          lightSquareStyle: { backgroundColor: "var(--board-light)" },
          animationDurationInMs: 200,
          clearArrowsOnPositionChange: true,
          squareRenderer: ({ square, children }) => (
            <div className="sq">
              {/* Tint drawn here: a custom square renderer replaces the board's own squareStyles. */}
              {squareStyles[square] && <span className="sq-tint" style={squareStyles[square]} />}
              {marks?.includes(square) && <span className="sq-tint" style={{ background: MARK }} />}
              {square === selected && <span className="sq-tint" style={{ background: "rgba(255, 235, 59, 0.5)" }} />}
              {square === hint && <span className="sq-hint" />}
              {children}
              {targets.has(square as Square) && <span className={captureTargets.has(square as Square) ? "sq-ring" : "sq-dot"} />}
              {square === badgeSquare && label && (
                <span className="sq-badge" data-testid="square-badge" data-label={label}>
                  <Badge label={label} size={24} />
                </span>
              )}
            </div>
          ),
        }}
      />
    </div>
  );
});
