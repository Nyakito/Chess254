import { useSyncExternalStore } from "react";
import { db } from "../db";
import { getEngine } from "../engine/engine";
import { parseGame } from "../lib/pgn";
import { keepAwake } from "../lib/wakeLock";
import { analysePositions, bookPliesOf, buildReview, needsNewAnalysis } from "./analyse";
import { loadOpenings } from "./openings";
import { REVIEW_SETTINGS } from "./settings";

export interface QueueState {
  running: boolean;
  /** Game being analysed now, and how far it is. */
  current: string | null;
  progress: number; // 0..1 within the current game
  done: number;
  total: number;
  error: string | null;
}

const KEY = "reviewQueue";

/**
 * Reviews a list of games one after another. It can be paused, and the list is saved, so it
 * carries on later where it stopped. Opening a review screen holds it, so the two don't share
 * the engine; leaving lets it go on.
 */
class ReviewQueue {
  private state: QueueState = { running: false, current: null, progress: 0, done: 0, total: 0, error: null };
  private listeners = new Set<() => void>();
  private ctrl: AbortController | null = null;
  private held = false;
  private wantRunning = false;

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };
  get = () => this.state;

  private set(p: Partial<QueueState>) {
    this.state = { ...this.state, ...p };
    this.listeners.forEach((l) => l());
  }

  /** Add games and start. Games already reviewed with the current settings are skipped. */
  async start(ids: string[]) {
    const saved = ((await db.kv.get(KEY))?.value as string[] | undefined) ?? [];
    const list = [...new Set([...saved, ...ids])];
    const todo: string[] = [];
    for (const id of list) {
      const r = await db.reviews.get(id);
      if (!r || needsNewAnalysis(r)) todo.push(id);
    }
    await db.kv.put({ key: KEY, value: todo });
    this.wantRunning = true;
    this.set({ total: todo.length, done: 0, error: null });
    void this.run();
  }

  pause() {
    this.wantRunning = false;
    this.ctrl?.abort();
  }

  /** While a review screen is open. */
  hold() {
    this.held = true;
    this.ctrl?.abort();
  }
  release() {
    this.held = false;
    if (this.wantRunning) void this.run();
  }

  /** Games still waiting from an earlier session. */
  async pending(): Promise<number> {
    return (((await db.kv.get(KEY))?.value as string[] | undefined) ?? []).length;
  }

  private async run() {
    if (this.ctrl || this.held || !this.wantRunning) return;
    const c = (this.ctrl = new AbortController());
    this.set({ running: true });
    const release = await keepAwake();
    try {
      const engine = getEngine();
      await engine.ready;
      const openings = await loadOpenings().catch(() => null);
      for (;;) {
        if (c.signal.aborted) break;
        const todo = ((await db.kv.get(KEY))?.value as string[] | undefined) ?? [];
        const id = todo[0];
        if (!id) {
          this.wantRunning = false;
          break;
        }
        const game = await db.games.get(id);
        const existing = await db.reviews.get(id);
        let parsed: ReturnType<typeof parseGame> | null = null;
        if (game && (!existing || needsNewAnalysis(existing))) {
          this.set({ current: id, progress: 0 });
          try {
            parsed = parseGame(game.pgn);
          } catch {
            parsed = null; // a PGN that can't be read is skipped, not retried forever
          }
        }
        if (game && parsed && (!existing || needsNewAnalysis(existing))) {
          const t0 = performance.now();
          const positions = await analysePositions(engine, parsed, {
            signal: c.signal,
            bookPlies: bookPliesOf(parsed, openings),
            onProgress: (done, total) => this.set({ progress: done / total }),
          });
          if (!positions) break; // paused or held: this game starts again next time
          await db.reviews.put(buildReview(id, parsed, positions, {
            engine: engine.name, nodes: REVIEW_SETTINGS.engine.nodes, createdAt: Date.now(), durationMs: Math.round(performance.now() - t0),
          }, openings));
        }
        await db.kv.put({ key: KEY, value: todo.slice(1) });
        this.set({ done: this.state.done + 1 });
      }
    } catch (e) {
      this.wantRunning = false;
      this.set({ error: e instanceof Error ? e.message : "Reviewing stopped." });
    } finally {
      release();
      this.ctrl = null;
      this.set({ running: false, current: null, progress: 0 });
      // Released while stopping: go on.
      if (this.wantRunning && !this.held) void this.run();
    }
  }
}

export const reviewQueue = new ReviewQueue();

export function useReviewQueue(): QueueState {
  return useSyncExternalStore(reviewQueue.subscribe, reviewQueue.get);
}
