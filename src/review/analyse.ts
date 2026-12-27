import { Chess } from "chess.js";
import type { Engine } from "../engine/engine";
import type { ParsedGame } from "../lib/pgn";
import { classifyMoves, gameAccuracy } from "./classify";
import { bookInfo, type OpeningIndex } from "./openings";
import { REVIEW_SETTINGS, type ReviewSettings } from "./settings";
import type { PositionAnalysis, StoredReview } from "./types";

export interface AnalyseOptions {
  nodes?: number;
  /** Positions before this many book plies get only a short search. */
  bookPlies?: number;
  signal?: AbortSignal;
  /** Called after each position with (done, total) and the positions finished so far. */
  onProgress?: (done: number, total: number, positions: PositionAnalysis[]) => void;
  /** Called while a position is being searched, with the engine's current lines. */
  onSearch?: (index: number, lines: PositionAnalysis["lines"]) => void;
}

/** How many opening plies are book, so their positions can get a short search. */
export function bookPliesOf(game: ParsedGame, openings: OpeningIndex | null): number {
  return openings ? bookInfo(openings, game.plies.map((p) => p.fenAfter)).bookPlies : 0;
}

/** Every position in the game, from the start to the final one. */
export function gamePositions(game: ParsedGame): string[] {
  return [game.startFen, ...game.plies.map((p) => p.fenAfter)];
}

/**
 * Analyse each position with MultiPV 2 and a fixed node count. The hash is cleared once at the
 * start and then kept, so later positions benefit from earlier searches, and the same game
 * always gives the same result. Finished positions aren't sent to the engine.
 * Returns null if cancelled.
 */
export async function analysePositions(engine: Engine, game: ParsedGame, opts: AnalyseOptions = {}): Promise<PositionAnalysis[] | null> {
  const nodes = opts.nodes ?? REVIEW_SETTINGS.engine.nodes;
  const fens = gamePositions(game);
  const out: PositionAnalysis[] = [];
  for (const [i, fen] of fens.entries()) {
    if (opts.signal?.aborted) return null;
    if (new Chess(fen).isGameOver()) {
      out.push({ fen, lines: [] });
    } else {
      const r = await engine.analyse(fen, {
        nodes: i < (opts.bookPlies ?? 0) ? REVIEW_SETTINGS.engine.bookNodes : nodes,
        multipv: REVIEW_SETTINGS.engine.multipv, fresh: i === 0, signal: opts.signal,
        onUpdate: opts.onSearch && ((lines) => opts.onSearch!(i, lines.map((l) => ({ score: l.score, pv: l.pv.slice(0, 1), depth: l.depth })))),
      });
      if (r.cancelled) return null;
      out.push({ fen, lines: r.lines.map((l) => ({ score: l.score, pv: l.pv.slice(0, 16), depth: l.depth })) });
    }
    opts.onProgress?.(i + 1, fens.length, out.slice());
  }
  return out;
}

/** Labels and accuracy from stored engine results. Cheap: no engine involved. */
export function buildReview(
  gameId: string,
  game: ParsedGame,
  positions: PositionAnalysis[],
  meta: { engine: string; nodes: number; createdAt: number; durationMs?: number },
  openings: OpeningIndex | null,
  settings: ReviewSettings = REVIEW_SETTINGS,
): StoredReview {
  const bookPlies = openings ? bookInfo(openings, game.plies.map((p) => p.fenAfter)).bookPlies : 0;
  const elo = (k: string) => (Number(game.headers[k]) > 0 ? Number(game.headers[k]) : undefined);
  const ratings = { w: elo("WhiteElo"), b: elo("BlackElo") };
  const moves = classifyMoves({ plies: game.plies, positions, bookPlies, ratings }, settings);
  return {
    gameId,
    ...meta,
    positions,
    settingsVersion: settings.version,
    moves,
    accuracy: gameAccuracy(game.plies, moves),
  };
}

/** A saved review is reusable unless it was made with fewer nodes than the settings ask for. */
export function needsNewAnalysis(r: StoredReview, settings: ReviewSettings = REVIEW_SETTINGS): boolean {
  // A review made with more nodes is at least as good: keep it rather than spend the battery again.
  return r.nodes < settings.engine.nodes;
}

/** Re-label a saved review if the settings changed since it was made. */
export function refreshReview(r: StoredReview, game: ParsedGame, openings: OpeningIndex | null, settings: ReviewSettings = REVIEW_SETTINGS): StoredReview {
  if (r.settingsVersion === settings.version) return r;
  return buildReview(r.gameId, game, r.positions, { engine: r.engine, nodes: r.nodes, createdAt: r.createdAt, durationMs: r.durationMs }, openings, settings);
}
