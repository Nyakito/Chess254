import { useCallback, useEffect, useRef, useState } from "react";
import { db, type GameRecord } from "../db";
import { getEngine } from "../engine/engine";
import { parseGame, type ParsedGame } from "../lib/pgn";
import { keepAwake } from "../lib/wakeLock";
import { addChecks, analysePositions, bookPliesOf, buildReview, needsNewAnalysis, refreshReview } from "./analyse";
import { loadOpenings, type OpeningIndex } from "./openings";
import { REVIEW_SETTINGS } from "./settings";
import type { PositionAnalysis, StoredReview } from "./types";

export type ReviewState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "idle"; game: GameRecord; parsed: ParsedGame }
  | {
      kind: "analysing"; game: GameRecord; parsed: ParsedGame; done: number; total: number;
      /** Positions finished so far, so the screen can play the game out as it's analysed. */
      positions: PositionAnalysis[];
      /** The engine's current view of the position being searched. */
      searching: { index: number; lines: PositionAnalysis["lines"] } | null;
      openings: OpeningIndex | null;
    }
  | { kind: "ready"; game: GameRecord; parsed: ParsedGame; review: StoredReview };

const openingsOrNull = (): Promise<OpeningIndex | null> => loadOpenings().catch(() => null);

/** Load a game and its saved review. Tapping a game starts its review straight away. */
export function useReview(gameId: string, autoStart = true): ReviewState & { start(): void; cancel(): void } {
  const [state, setState] = useState<ReviewState>({ kind: "loading" });
  const ctrl = useRef<AbortController | null>(null);
  const base = useRef<{ game: GameRecord; parsed: ParsedGame } | null>(null);
  const upgrade = useRef<AbortController | null>(null);

  const start = useCallback(async () => {
    const b = base.current;
    if (!b || ctrl.current) return;
    const c = (ctrl.current = new AbortController());
    // A cancelled run must not overwrite the state of a newer one (React may remount the screen).
    const set = (st: ReviewState) => !c.signal.aborted && setState(st);
    const release = await keepAwake();
    try {
      const engine = getEngine();
      await engine.ready;
      const total = b.parsed.plies.length + 1;
      const openings = await openingsOrNull();
      const t0 = performance.now();
      let live = { done: 0, positions: [] as PositionAnalysis[], searching: null as { index: number; lines: PositionAnalysis["lines"] } | null };
      const show = () => set({ kind: "analysing", ...b, total, openings, ...live });
      show();
      let lastPaint = 0;
      const positions = await analysePositions(engine, b.parsed, {
        signal: c.signal,
        bookPlies: bookPliesOf(b.parsed, openings),
        onProgress: (done, _t, ps) => { live = { done, positions: ps, searching: null }; show(); },
        // Engine updates come many times a second; repaint at most every 120 ms.
        onSearch: (index, lines) => {
          const now = performance.now();
          if (now - lastPaint < 120) return;
          lastPaint = now;
          live = { ...live, searching: { index, lines } };
          show();
        },
      });
      if (!positions) {
        if (ctrl.current === c) setState({ kind: "idle", ...b });
        return;
      }
      const review = buildReview(b.game.id, b.parsed, positions, { engine: engine.name, nodes: REVIEW_SETTINGS.engine.nodes, createdAt: Date.now(), durationMs: Math.round(performance.now() - t0) }, openings);
      await db.reviews.put(review);
      set({ kind: "ready", ...b, review });
    } catch (e) {
      set({ kind: "error", message: e instanceof Error ? e.message : "The review failed." });
    } finally {
      release();
      if (ctrl.current === c) ctrl.current = null;
    }
  }, []);

  // Cancel keeps ctrl.current until the run ends, so the run itself can go back to "idle".
  const cancel = useCallback(() => ctrl.current?.abort(), []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const game = await db.games.get(gameId);
      if (!alive) return;
      if (!game) return setState({ kind: "error", message: "That game isn't on this device any more." });
      let parsed: ParsedGame;
      try {
        parsed = parseGame(game.pgn);
      } catch (e) {
        return setState({ kind: "error", message: e instanceof Error ? e.message : "Couldn't read this game." });
      }
      if (game.isNew) void db.games.update(game.id, { isNew: false });
      base.current = { game, parsed };
      const saved = await db.reviews.get(gameId);
      if (!alive) return;
      if (saved && !needsNewAnalysis(saved)) {
        const fresh = refreshReview(saved, parsed, await openingsOrNull());
        if (fresh !== saved) await db.reviews.put(fresh);
        if (alive) setState({ kind: "ready", game, parsed, review: fresh });
        // Reviews saved before the extra searches existed get them now, in the background.
        if (!fresh.checked) {
          const c = new AbortController();
          upgrade.current = c;
          const engine = getEngine();
          await engine.ready;
          const openings = await openingsOrNull();
          const positions = fresh.positions.map((p) => ({ ...p }));
          if (!(await addChecks(engine, parsed, positions, { bookPlies: bookPliesOf(parsed, openings), signal: c.signal })) || !alive) return;
          const checked = buildReview(fresh.gameId, parsed, positions, { engine: fresh.engine, nodes: fresh.nodes, createdAt: fresh.createdAt, durationMs: fresh.durationMs, checked: true }, openings);
          await db.reviews.put(checked);
          if (alive) setState({ kind: "ready", game, parsed, review: checked });
        }
        return;
      }
      setState({ kind: "idle", game, parsed });
      if (autoStart) void start();
    })();
    return () => {
      alive = false;
      upgrade.current?.abort();
      ctrl.current?.abort();
      ctrl.current = null;
    };
  }, [gameId, autoStart, start]);

  return { ...state, start, cancel };
}
