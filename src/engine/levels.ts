import type { SearchOptions } from "./engine";

/** One playing level for "Play it out": a name and how the engine searches at it. */
export interface Level {
  id: string;
  name: string;
  note: string;
  search: Pick<SearchOptions, "strength" | "nodes" | "movetime">;
}

/** The Elo levels we'd like, kept only where the engine's UCI_Elo range allows them. */
const ELO_STEPS = [1400, 1700, 2000, 2400];

/**
 * Levels from beginner to full strength. The weakest use Skill Level with a small node limit,
 * because UCI_Elo can't go below the engine's minimum. The rest use UCI_Elo, within the range
 * the engine reported in its `uci` output, so nothing is assumed about the build.
 */
export function buildLevels(spin: Map<string, { min: number; max: number; def: number }>): Level[] {
  const levels: Level[] = [];
  const skill = spin.get("Skill Level");
  if (skill) {
    const weak: [string, string, number, number][] = [
      ["Beginner", "Leaves pieces hanging", 0, 400],
      ["Novice", "Sees simple threats", 3, 3_000],
      ["Casual", "A relaxed club player", 6, 20_000],
    ];
    for (const [name, note, s, nodes] of weak) {
      levels.push({ id: `skill${s}`, name, note, search: { strength: { skill: Math.max(skill.min, Math.min(skill.max, s)) }, nodes } });
    }
  }
  const elo = spin.get("UCI_Elo");
  if (elo) {
    for (const e of ELO_STEPS) {
      if (e < elo.min || e > elo.max) continue;
      levels.push({ id: `elo${e}`, name: `Elo ${e}`, note: e < 2000 ? "A solid club player" : e < 2400 ? "A strong club player" : "Master strength", search: { strength: { elo: e }, movetime: 700 } });
    }
  }
  levels.push({ id: "full", name: "Full strength", note: "Stockfish at its best", search: { movetime: 1500 } });
  return levels;
}

/** The level for endgame lessons: full strength, as the spec asks. */
export const FULL_STRENGTH: Level["search"] = { movetime: 1500 };
