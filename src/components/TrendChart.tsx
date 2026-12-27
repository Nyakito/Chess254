import { useEffect, useRef, useState } from "react";

export interface TrendPoint {
  /** Time, ms. */
  t: number;
  y: number;
  /** Tooltip text, e.g. "82% vs SampleB". */
  label: string;
}

interface Props {
  points: TrendPoint[];
  color: string;
  /** Name for screen readers and the table. */
  title: string;
  format: (y: number) => string;
  /** Fixed y range, e.g. 0-100 for accuracy. Otherwise it fits the data. */
  domain?: [number, number];
  /** A tap on a point: for accuracy, open that game's review. */
  onSelect?: (i: number) => void;
}

const H = 168;
const PAD = { top: 12, right: 12, bottom: 24, left: 40 };
const dateFmt = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** "Nice" round ticks across a range. */
function ticks(lo: number, hi: number, n = 3): number[] {
  const span = hi - lo || 1;
  const step0 = span / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(v);
  return out;
}

/**
 * One series over time: a 2px line, dots big enough to tap, a recessive grid, and a tooltip on
 * hover or tap. Its numbers are also in a table for screen readers.
 */
export function TrendChart({ points, color, title, format, domain, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!points.length) return null;
  const ys = points.map((p) => p.y);
  let [lo, hi] = domain ?? [Math.min(...ys), Math.max(...ys)];
  if (!domain) { const pad = Math.max(10, (hi - lo) * 0.15); lo -= pad; hi += pad; }
  const t0 = points[0].t, t1 = points[points.length - 1].t;
  const iw = w - PAD.left - PAD.right, ih = H - PAD.top - PAD.bottom;
  // Evenly spaced when there are few points or they share a day; by time otherwise.
  const byIndex = points.length < 3 || t1 === t0;
  const x = (i: number) => PAD.left + (points.length === 1 ? iw / 2 : byIndex ? (i / (points.length - 1)) * iw : ((points[i].t - t0) / (t1 - t0)) * iw);
  const y = (v: number) => PAD.top + ih - ((v - lo) / (hi - lo || 1)) * ih;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join("");
  const dots = points.length <= 60;

  function nearest(clientX: number) {
    const r = box.current!.getBoundingClientRect();
    const px = clientX - r.left;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    return best;
  }

  const a = active !== null ? points[active] : null;
  return (
    <div className="trend" ref={box}>
      <svg width={w} height={H} role="img" aria-label={`${title}: ${points.length} points, latest ${format(points[points.length - 1].y)}`}
        onPointerMove={(e) => { if (e.pointerType === "mouse") setActive(nearest(e.clientX)); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }}
        onClick={(e) => {
          const i = nearest(e.clientX);
          if (active === i && onSelect) onSelect(i);
          else setActive(i);
        }}>
        {ticks(lo, hi).map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={w - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="trend-tick">{format(v)}</text>
          </g>
        ))}
        <text x={PAD.left} y={H - 6} className="trend-tick">{dateFmt(t0)}</text>
        {t1 !== t0 && <text x={w - PAD.right} y={H - 6} textAnchor="end" className="trend-tick">{dateFmt(t1)}</text>}
        {a && <line x1={x(active!)} x2={x(active!)} y1={PAD.top} y2={PAD.top + ih} stroke="var(--muted)" strokeWidth={1} strokeDasharray="3 3" />}
        <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (dots || i === active || i === points.length - 1) && (
          <circle key={i} cx={x(i)} cy={y(p.y)} r={i === active ? 6 : 4} fill={color} stroke="var(--panel)" strokeWidth={2} />
        ))}
      </svg>
      {a && (
        <div className="trend-tip" style={{ left: Math.min(Math.max(x(active!), 70), w - 70) }} role="status">
          <strong>{format(a.y)}</strong> <span className="muted">{dateFmt(a.t)}</span>
          <span className="small">{a.label}</span>
          {onSelect && <button className="link small" onClick={() => onSelect(active!)}>Open</button>}
        </div>
      )}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th>Date</th><th>Value</th><th>Note</th></tr></thead>
        <tbody>{points.map((p, i) => <tr key={i}><td>{dateFmt(p.t)}</td><td>{format(p.y)}</td><td>{p.label}</td></tr>)}</tbody>
      </table>
    </div>
  );
}
