import { openingFamily, type OpeningLine } from "../review/openings";

let loaded: Promise<OpeningLine[]> | null = null;

/** Every named Lichess line (about 3,900, 50 KB compressed), cached offline by the service worker. */
export function loadOpeningLines(): Promise<OpeningLine[]> {
  return (loaded ??= fetch(`${import.meta.env.BASE_URL}data/opening-lines.json`)
    .then((r) => {
      if (!r.ok) throw new Error("Couldn't load the openings list.");
      return r.json() as Promise<OpeningLine[]>;
    })
    .catch((e) => { loaded = null; throw e; }));
}

export interface Family { name: string; lines: number[] }

/** Lines grouped by family, keeping their index in the full list. Filtered by a search over names, ECO codes and moves. */
export function families(lines: OpeningLine[], query: string): Family[] {
  const q = query.trim().toLowerCase();
  const map = new Map<string, number[]>();
  lines.forEach(([eco, name, moves], i) => {
    if (q && !name.toLowerCase().includes(q) && eco.toLowerCase() !== q && !moves.toLowerCase().startsWith(q)) return;
    const f = openingFamily(name);
    map.set(f, [...(map.get(f) ?? []), i]);
  });
  return [...map].map(([name, l]) => ({ name, lines: l })).sort((a, b) => b.lines.length - a.lines.length || a.name.localeCompare(b.name));
}
