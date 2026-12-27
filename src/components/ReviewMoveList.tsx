import { useEffect, useRef } from "react";
import type { PlyInfo } from "../lib/pgn";
import type { MoveResult } from "../review/types";
import { Badge } from "./Badge";

/** Move list with each move's badge. `current` is the number of plies played on the board. */
export function ReviewMoveList({ plies, moves, current, onSelect }: { plies: PlyInfo[]; moves: MoveResult[]; current: number; onSelect: (ply: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector(".move.current")?.scrollIntoView({ block: "nearest" });
  }, [current]);
  const blackFirst = plies[0]?.color === "b";
  const startNo = Number(plies[0]?.fenBefore.split(" ")[5] ?? 1);
  const rows: { n: number; w?: number; b?: number }[] = [];
  plies.forEach((p, i) => {
    const r = Math.floor((i + (blackFirst ? 1 : 0)) / 2);
    rows[r] ??= { n: startNo + r };
    rows[r][p.color] = i;
  });
  const cell = (i?: number) => {
    if (i === undefined) return <span className="move empty">…</span>;
    const p = plies[i], m = moves[i];
    return (
      <button className={`move${p.ply === current ? " current" : ""}`} onClick={() => onSelect(p.ply)} data-label={m?.label}>
        {m && <Badge label={m.label} size={16} title={false} />}
        <span>{p.san}</span>
      </button>
    );
  };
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
