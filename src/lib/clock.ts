/** Clock times from chess.com PGNs: `1. e4 {[%clk 0:02:59.9]}` after every move. */

export interface TimeControl {
  base: number; // seconds
  increment: number; // seconds
}

/** "180+2" → 3 minutes plus 2 seconds. Daily games ("1/86400") and unknown formats give null. */
export function parseTimeControl(tc: string | undefined): TimeControl | null {
  const m = /^(\d+)(?:\+(\d+(?:\.\d+)?))?$/.exec(tc?.trim() ?? "");
  if (!m) return null;
  return { base: Number(m[1]), increment: Number(m[2] ?? 0) };
}

/** Seconds left on the mover's clock after each ply, or null when the PGN has no clock for every move. */
export function parseClocks(pgn: string, plies: number): number[] | null {
  const body = pgn.replace(/^\s*\[[^\]]*\]\s*$/gm, "");
  const out: number[] = [];
  for (const m of body.matchAll(/\[%clk\s+(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/g)) {
    out.push(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]));
  }
  return plies > 0 && out.length === plies ? out : null;
}

export interface MoveTime {
  /** Seconds the mover had before thinking. */
  left: number;
  /** Seconds spent on the move. */
  spent: number;
}

/**
 * Time left before each move and time spent on it. The clock after a move includes the increment,
 * so spent = clock before − clock after + increment. Each side starts on the base time.
 */
export function moveTimes(clocks: number[], tc: TimeControl): MoveTime[] {
  const last: [number, number] = [tc.base, tc.base];
  return clocks.map((after, i) => {
    const side = i % 2;
    const left = last[side];
    last[side] = after;
    return { left, spent: Math.max(0, left - after + tc.increment) };
  });
}
