import { defaultPieces } from "react-chessboard";

/** One of the board's own cburnett pieces, used as an icon. */
export function PieceIcon({ piece, color = "w", size = 28 }: { piece: string; color?: "w" | "b"; size?: number }) {
  const render = defaultPieces[`${color}${piece.toUpperCase()}`];
  if (!render) return null;
  return <span className="piece-icon" style={{ width: size, height: size }}>{render({ svgStyle: { width: size, height: size } })}</span>;
}
