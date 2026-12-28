import { Chess } from "chess.js";
import type { Engine } from "../engine/engine";
import type { ParsedGame } from "../lib/pgn";
import { classifyMoves, gameAccuracy } from "./classify";
import { bookInfo, type OpeningIndex } from "./openings";
import { REVIEW_SETTINGS, type ReviewSettings } from "./settings";
import type { MoveCheck, PositionAnalysis, StoredLine, StoredReview } from "./types";
import { isPlainRetreat, nullMoveFen, shallowDepthFor } from "./tricky";
import type { PvLine } from "../engine/uci";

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
  if (!(await addChecks(engine, game, out, { bookPlies: opts.bookPlies ?? 0, signal: opts.signal }))) return null;
  return out;
}

const store = (lines: PvLine[]): StoredLine[] => lines.map((l) => ({ score: l.score, pv: l.pv.slice(0, 16), depth: l.depth }));

function ratingsOf(game: ParsedGame) {
  const elo = (k: string) => (Number(game.headers[k]) > 0 ? Number(game.headers[k]) : undefined);
  return { w: elo("WhiteElo"), b: elo("BlackElo") };
}

/**
 * The extra searches, only for moves that might be Brilliant, Great or Tricky (a handful per
 * game): the position again at five times the nodes, the opponent's replies, and for Tricky what
 * the move threatens and whether a very shallow search finds it. Stored on the positions, so
 * labels stay a pure function of stored results. Returns false if cancelled.
 */
export async function addChecks(engine: Engine, game: ParsedGame, positions: PositionAnalysis[], opts: { bookPlies: number; signal?: AbortSignal }, s: ReviewSettings = REVIEW_SETTINGS): Promise<boolean> {
  const ratings = ratingsOf(game);
  const prelim = classifyMoves({ plies: game.plies, positions, bookPlies: opts.bookPlies, ratings }, s);
  const deepNodes = s.engine.nodes * s.recheckFactor;
  const t = s.tricky;
  for (const [i, m] of prelim.entries()) {
    const ply = game.plies[i], pos = positions[i];
    if (pos.check || !pos.lines.length) continue;
    const prev = game.plies[i - 1];
    const recapture = !!prev && prev.flags.capture && ply.flags.capture && prev.to === ply.to;
    const special = m.label === "brilliant" || m.label === "great";
    const maybeTricky = (m.label === "good" || m.label === "inaccuracy") && m.loss > t.minLoss && m.loss <= t.maxLoss
      && !recapture && !isPlainRetreat(ply.fenBefore, ply.uci);
    if (!special && !maybeTricky) continue;
    const search = async (fen: string, o: { nodes?: number; depth?: number; multipv: number }) => {
      const r = await engine.analyse(fen, { ...o, signal: opts.signal });
      if (r.cancelled) throw new Cancelled();
      return store(r.lines);
    };
    const check: MoveCheck = {};
    try {
      if (maybeTricky) {
        const depth = shallowDepthFor(ratings[ply.color] ?? s.defaultRating, t);
        check.shallow = { depth, moves: (await search(pos.fen, { depth, multipv: 3 })).map((l) => l.pv[0]) };
        // A move a shallow search finds can't be Tricky: no need to look further.
        if (check.shallow.moves.includes(ply.uci)) { pos.check = check; continue; }
        const threatFen = nullMoveFen(ply.fenAfter);
        if (threatFen) check.threat = await search(threatFen, { nodes: s.engine.nodes, multipv: 1 });
        const best = pos.lines[0].pv[0];
        const c = new Chess(pos.fen);
        const bestFen = (() => { try { c.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }); return nullMoveFen(c.fen()); } catch { return null; } })();
        if (bestFen) check.bestThreat = await search(bestFen, { nodes: s.engine.nodes, multipv: 1 });
      }
      check.deep = await search(pos.fen, { nodes: deepNodes, multipv: 2 });
      if (!new Chess(ply.fenAfter).isGameOver()) check.replies = await search(ply.fenAfter, { nodes: deepNodes, multipv: 2 });
    } catch (e) {
      if (e instanceof Cancelled) return false;
      throw e;
    }
    pos.check = check;
  }
  return true;
}

class Cancelled extends Error {}

/** Labels and accuracy from stored engine results. Cheap: no engine involved. */
export function buildReview(
  gameId: string,
  game: ParsedGame,
  positions: PositionAnalysis[],
  meta: { engine: string; nodes: number; createdAt: number; durationMs?: number; checked?: boolean },
  openings: OpeningIndex | null,
  settings: ReviewSettings = REVIEW_SETTINGS,
): StoredReview {
  const bookPlies = openings ? bookInfo(openings, game.plies.map((p) => p.fenAfter)).bookPlies : 0;
  const ratings = ratingsOf(game);
  const moves = classifyMoves({ plies: game.plies, positions, bookPlies, ratings }, settings);
  return {
    gameId,
    checked: true,
    ...meta,
    positions,
    settingsVersion: settings.version,
    moves,
    accuracy: gameAccuracy(game.plies, moves, settings),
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
  return buildReview(r.gameId, game, r.positions, { engine: r.engine, nodes: r.nodes, createdAt: r.createdAt, durationMs: r.durationMs, checked: !!r.checked }, openings, settings);
}
