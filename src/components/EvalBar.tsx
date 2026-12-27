import { formatScore, winChance } from "../engine/score";
import type { LiveEval } from "../engine/useEval";

/** Vertical bar: the white part is White's winning chance. Follows the board's orientation. */
export function EvalBar({ ev, orientation }: { ev: LiveEval | null; orientation: "white" | "black" }) {
  const white = ev?.result ? (ev.result === "1-0" ? 1 : ev.result === "0-1" ? 0 : 0.5) : ev ? winChance(ev.score) : 0.5;
  const label = ev?.result ?? (ev ? formatScore(ev.score) : "…");
  const whiteAhead = white >= 0.5;
  const pct = `${(white * 100).toFixed(1)}%`;
  const flipped = orientation === "black";
  return (
    <div className={`evalbar${flipped ? " flipped" : ""}`} role="meter" aria-label="Evaluation" aria-valuetext={label}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(white * 100)} data-testid="evalbar">
      <div className="evalbar-white" style={{ height: pct }} />
      <span className={`evalbar-label ${whiteAhead !== flipped ? "bottom" : "top"} ${whiteAhead ? "on-white" : "on-black"}`}>
        {label.replace(/^\+/, "")}
      </span>
    </div>
  );
}
