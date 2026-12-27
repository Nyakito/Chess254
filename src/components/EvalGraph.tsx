import { LABEL_META } from "./Badge";
import type { MoveResult } from "../review/types";

interface Props {
  /** White's winning chance (0..1) at each position, from the start to the end. */
  values: number[];
  moves: MoveResult[];
  current?: number;
  onSelect?: (ply: number) => void;
}

const MARKED = new Set(["brilliant", "great", "miss", "mistake", "blunder"]);

/** White's winning chances over the game. Tap a point to go to that move. */
export function EvalGraph({ values, moves, current, onSelect }: Props) {
  const W = 600, H = 120;
  const n = Math.max(1, values.length - 1);
  const x = (i: number) => (i / n) * W;
  const y = (v: number) => (1 - v) * H;
  const top = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `0,${H} ${top} ${W},${H}`;
  return (
    <div className="evalgraph" onClick={(e) => {
      if (!onSelect) return;
      const r = e.currentTarget.getBoundingClientRect();
      onSelect(Math.round(((e.clientX - r.left) / r.width) * n));
    }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Evaluation graph: White's winning chances during the game">
        <rect width={W} height={H} fill="#403d39" />
        <polygon points={area} fill="#f4f2ee" />
        <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="#8a8784" strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        {current !== undefined && <line x1={x(current)} x2={x(current)} y1={0} y2={H} stroke="#81b64c" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
      </svg>
      {/* Dots as HTML so they stay round however the graph is stretched. */}
      {moves.map((m, i) =>
        MARKED.has(m.label) ? (
          <span key={i} className="evalgraph-dot" title={`${LABEL_META[m.label].name}, move ${Math.ceil((i + 1) / 2)}`}
            style={{ left: `${(x(i + 1) / W) * 100}%`, top: `${(y(values[i + 1]) / H) * 100}%`, background: LABEL_META[m.label].color }} />
        ) : null,
      )}
    </div>
  );
}
