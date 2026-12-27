import { Chess } from "chess.js";

/**
 * Opening book from lichess-org/chess-openings (CC0). Keys are positions (FEN without the
 * move counters), so transpositions count as book too. A value of 0 marks a position that
 * lies on a named line but isn't the end of one.
 */
export type OpeningIndex = Record<string, [eco: string, name: string] | 0>;

/** The position part of a FEN: placement, side to move, castling, en passant. */
export function positionKey(fen: string): string {
  return fen.split(" ").slice(0, 4).join(" ");
}

/** Build the index from the TSV files' text (columns eco, name, pgn). Used at build time. */
export function buildOpeningIndex(tsvs: string[]): OpeningIndex {
  const index: OpeningIndex = {};
  for (const tsv of tsvs) {
    for (const row of tsv.split("\n").slice(1)) {
      const [eco, name, pgn] = row.split("\t");
      if (!pgn) continue;
      const c = new Chess();
      c.loadPgn(pgn);
      const moves = c.history({ verbose: true });
      moves.forEach((m, i) => {
        const key = positionKey(m.after);
        if (i === moves.length - 1) index[key] = [eco, name];
        else index[key] ??= 0;
      });
    }
  }
  return index;
}

/**
 * Which plies are book: every move up to and including the last one whose resulting position
 * is in the index, as long as every earlier move was book too.
 * Returns the number of book plies and the deepest named opening reached.
 */
export function bookInfo(index: OpeningIndex, fensAfter: string[]): { bookPlies: number; opening: { eco: string; name: string } | null } {
  let bookPlies = 0;
  let opening: { eco: string; name: string } | null = null;
  for (const fen of fensAfter) {
    const v = index[positionKey(fen)];
    if (v === undefined) break;
    bookPlies++;
    if (v) opening = { eco: v[0], name: v[1] };
  }
  return { bookPlies, opening };
}

/** The family is the part before the colon: "Sicilian Defense: Najdorf Variation" → "Sicilian Defense". */
export function openingFamily(name: string): string {
  return name.split(":")[0].trim();
}

let loaded: Promise<OpeningIndex> | null = null;
/** Load the generated index once (about 1 MB, cached offline by the service worker). */
export function loadOpenings(): Promise<OpeningIndex> {
  return (loaded ??= fetch(`${import.meta.env.BASE_URL}data/openings.json`).then((r) => {
    if (!r.ok) throw new Error("Couldn't load the openings data.");
    return r.json() as Promise<OpeningIndex>;
  }));
}
