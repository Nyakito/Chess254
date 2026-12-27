/** "just now", "2 minutes ago", "3 hours ago", "yesterday", "5 days ago". */
export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** chess.com time control: "180" → "3 min", "180+2" → "3 | 2", "1/86400" → "1 day". */
export function formatTimeControl(tc: string): string {
  if (!tc || tc === "-") return "";
  const daily = /^1\/(\d+)$/.exec(tc);
  if (daily) {
    const days = Math.round(Number(daily[1]) / 86400);
    return `${days} day${days === 1 ? "" : "s"}`;
  }
  const [base, inc] = tc.split("+").map(Number);
  const mins = base >= 60 ? `${+(base / 60).toFixed(1)}` : `${base}s`;
  return inc ? `${mins} | ${inc}` : base >= 60 ? `${mins} min` : mins;
}

export function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
}

/** The user's result from a chess.com result code. */
export function outcome(result?: string): "win" | "draw" | "loss" {
  if (result === "win") return "win";
  if (["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"].includes(result ?? "")) return "draw";
  return "loss";
}
