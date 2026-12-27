import { useEffect, useRef } from "react";
import type { Label } from "../review/types";
import { Badge } from "./Badge";

export interface StripItem {
  key: number; // ply (1-based) this item leads to
  san: string;
  color: "w" | "b";
  no: number; // move number
  label?: Label;
}

interface Props {
  items: StripItem[];
  current: number;
  onSelect: (key: number) => void;
  onPrev: () => void;
  onNext: () => void;
  atStart: boolean;
  atEnd: boolean;
  variant: "game" | "line";
}

/** Moves in one sideways row under the board. The current move stays in the middle. */
export function MoveStrip({ items, current, onSelect, onPrev, onNext, atStart, atEnd, variant }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = ref.current;
    const el = strip?.querySelector<HTMLElement>(".strip-move.current");
    if (!strip) return;
    // Scroll the strip only, never the page, so the board stays where it is.
    const target = el ? el.offsetLeft - strip.clientWidth / 2 + el.offsetWidth / 2 : 0;
    strip.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [current, items]);

  return (
    <div className={`strip strip-${variant}`} data-testid="move-strip">
      <button className="strip-arrow" onClick={onPrev} disabled={atStart} aria-label="Previous move">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <div className="strip-moves" ref={ref}>
        {items.map((m, i) => {
          const showNo = m.color === "w" || i === 0;
          return (
            <button key={m.key} className={`strip-move${m.key === current ? " current" : ""}`} onClick={() => onSelect(m.key)} data-label={m.label}>
              {showNo && <span className="strip-no">{m.no}{m.color === "w" ? "." : "…"}</span>}
              {m.label && <Badge label={m.label} size={18} title={false} />}
              <span className="strip-san">{m.san}</span>
            </button>
          );
        })}
      </div>
      <button className="strip-arrow" onClick={onNext} disabled={atEnd} aria-label="Step forward">
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
    </div>
  );
}
