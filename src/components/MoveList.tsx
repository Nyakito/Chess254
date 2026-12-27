import { useEffect, useRef } from "react";
import type { PlyInfo } from "../lib/pgn";

/** Moves in pairs. `current` is the number of plies played on the board (0 = start). */
export function MoveList({ plies, current, onSelect }: { plies: PlyInfo[]; current: number; onSelect: (ply: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector(".move.current")?.scrollIntoView({ block: "nearest" });
  }, [current]);
  const firstIsBlack = plies[0]?.color === "b";
  const rows: { n: number; w?: PlyInfo; b?: PlyInfo }[] = [];
  const startNo = Number(plies[0]?.fenBefore.split(" ")[5] ?? 1);
  plies.forEach((p, i) => {
    const idx = Math.floor((i + (firstIsBlack ? 1 : 0)) / 2);
    rows[idx] ??= { n: startNo + idx };
    if (p.color === "w") rows[idx].w = p;
    else rows[idx].b = p;
  });
  const cell = (p?: PlyInfo) =>
    p ? (
      <button className={`move${p.ply === current ? " current" : ""}`} onClick={() => onSelect(p.ply)}>{p.san}</button>
    ) : <span className="move empty">…</span>;
  return (
    <div className="movelist" ref={ref} data-testid="movelist">
      {rows.map((r) => (
        <div className="moverow" key={r.n}>
          <span className="moveno">{r.n}.</span>
          {cell(r.w)}
          {cell(r.b)}
        </div>
      ))}
    </div>
  );
}
