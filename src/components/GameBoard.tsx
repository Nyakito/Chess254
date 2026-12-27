import { useMemo, type CSSProperties } from "react";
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
}

const PLAIN = "rgba(255, 235, 59, 0.45)";

/** Hex colour with alpha, for tinting squares in a label's colour. */
function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** The read-only review board. All boards share the theme set in styles.css. */
export function GameBoard({ id, fen, orientation, lastMove, arrows = [] }: Props) {
  const squareStyles = useMemo<Record<string, CSSProperties>>(() => {
    if (!lastMove) return {};
    const bg = lastMove.label ? tint(LABEL_META[lastMove.label].color, 0.5) : PLAIN;
    return { [lastMove.from]: { background: bg }, [lastMove.to]: { background: bg } };
  }, [lastMove]);

  const badgeSquare = lastMove?.label ? lastMove.to : null;
  const label = lastMove?.label;

  return (
    <div className="board" data-testid="board" data-fen={fen}>
      <Chessboard
        options={{
          id,
          position: fen,
          boardOrientation: orientation,
          allowDragging: false,
          arrows: arrows.slice(0, 3).map((a) => ({ startSquare: a.from, endSquare: a.to, color: a.color })),
          darkSquareStyle: { backgroundColor: "var(--board-dark)" },
          lightSquareStyle: { backgroundColor: "var(--board-light)" },
          animationDurationInMs: 200,
          clearArrowsOnPositionChange: true,
          squareRenderer: ({ square, children }) => (
            <div className="sq">
              {/* Tint drawn here: a custom square renderer replaces the board's own squareStyles. */}
              {squareStyles[square] && <span className="sq-tint" style={squareStyles[square]} />}
              {children}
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
}
