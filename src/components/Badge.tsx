import type { Label } from "../review/types";

/** Name, colour and meaning of each label. Colours are starting points (docs/SPEC.md). */
export const LABEL_META: Record<Label, { name: string; color: string; symbol: string }> = {
  brilliant: { name: "Brilliant", color: "#1BACA6", symbol: "!!" },
  great: { name: "Great", color: "#5B8BB0", symbol: "!" },
  best: { name: "Best", color: "#81B64C", symbol: "★" },
  excellent: { name: "Excellent", color: "#96BC4B", symbol: "👍" },
  good: { name: "Good", color: "#95B776", symbol: "✓" },
  book: { name: "Book", color: "#A88865", symbol: "📖" },
  tricky: { name: "Tricky", color: "#9B6BC4", symbol: "!?" },
  inaccuracy: { name: "Inaccuracy", color: "#F7C631", symbol: "?!" },
  mistake: { name: "Mistake", color: "#FF8C1A", symbol: "?" },
  miss: { name: "Miss", color: "#FF7769", symbol: "✗" },
  blunder: { name: "Blunder", color: "#FA412D", symbol: "??" },
  forced: { name: "Forced", color: "#8A8A8A", symbol: "→" },
};

/** Order for the summary table. */
export const LABEL_ORDER: Label[] = ["brilliant", "great", "best", "excellent", "good", "book", "tricky", "inaccuracy", "mistake", "miss", "blunder", "forced"];

const W = "#fff";
/** The glyph inside each badge, drawn on a 20×20 grid. Original shapes, no copied icons. */
function Glyph({ label }: { label: Label }) {
  const text = (t: string, size = 11, dx = 0) => (
    <text x={10 + dx} y={10} dy="0.36em" textAnchor="middle" fontSize={size} fontWeight={800}
      fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" fill={W} letterSpacing={-0.6}>{t}</text>
  );
  switch (label) {
    case "brilliant": return text("!!", 10.5);
    case "great": return text("!", 12);
    case "tricky": return text("!?", 10);
    case "inaccuracy": return text("?!", 10);
    case "mistake": return text("?", 12);
    case "blunder": return text("??", 10);
    case "best": // five-point star
      return <path fill={W} d="M10 3.6l1.9 4 4.3.5-3.2 3 .9 4.3L10 13.2l-3.9 2.2.9-4.3-3.2-3 4.3-.5z" />;
    case "excellent": // thumbs up
      return <path fill={W} d="M4.5 9h2.3v6.4H4.5zM8 15.4V9.2l2.6-4.5c.3-.5 1-.6 1.4-.2.3.3.4.7.3 1.1L11.7 8h3.4c.8 0 1.4.8 1.2 1.6l-1.1 4.6c-.2.7-.8 1.2-1.5 1.2z" />;
    case "good": // tick
      return <path fill="none" stroke={W} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" d="M5.6 10.4l2.9 2.9 5.9-6.2" />;
    case "book": // open book
      return (
        <g fill={W}>
          <path d="M3.8 6.2c2-.6 4-.4 5.6.7v8.1c-1.6-1-3.6-1.2-5.6-.6z" />
          <path d="M16.2 6.2c-2-.6-4-.4-5.6.7v8.1c1.6-1 3.6-1.2 5.6-.6z" />
        </g>
      );
    case "miss": // cross
      return <path fill="none" stroke={W} strokeWidth={2.4} strokeLinecap="round" d="M6.5 6.5l7 7M13.5 6.5l-7 7" />;
    case "forced": // arrow
      return <path fill="none" stroke={W} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" d="M5 10h9M10.5 6l4 4-4 4" />;
  }
}

/** Round label badge. The symbol is always shown, so labels never depend on colour alone. */
export function Badge({ label, size = 20, title = true }: { label: Label; size?: number; title?: boolean }) {
  const m = LABEL_META[label];
  return (
    <svg className="badge" width={size} height={size} viewBox="0 0 20 20" role="img" aria-label={m.name}>
      {title && <title>{m.name}</title>}
      <circle cx={10} cy={10} r={9.4} fill={m.color} stroke="rgba(0,0,0,0.25)" strokeWidth={0.8} />
      <Glyph label={label} />
    </svg>
  );
}
