import { useState } from "react";
import { PgnError, gameTitle, parseGame, splitPgn, type ParsedGame } from "../lib/pgn";
import { OPERA_GAME } from "../lib/samples";

/** Paste a PGN or open a .pgn file. Works with no internet. */
export function ImportScreen({ onOpen }: { onOpen: (g: ParsedGame) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [choices, setChoices] = useState<ParsedGame[] | null>(null);

  function load(raw: string) {
    setError(null);
    setChoices(null);
    const parts = splitPgn(raw);
    if (parts.length === 0) return setError("Paste a game first.");
    const games: ParsedGame[] = [];
    let firstError: string | null = null;
    for (const p of parts) {
      try {
        games.push(parseGame(p));
      } catch (e) {
        firstError ??= e instanceof PgnError ? e.message : "Couldn't read that PGN.";
      }
    }
    if (games.length === 0) return setError(firstError);
    if (games.length === 1) return onOpen(games[0]);
    setChoices(games);
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 5_000_000) return setError("That file is too large. Export just the games you want to review.");
    const t = await f.text();
    setText(t);
    load(t);
  }

  return (
    <section className="panel import">
      <h2>Review a game</h2>
      <p className="muted">Paste a PGN, or open a <code>.pgn</code> file. This works offline.</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} spellCheck={false}
        placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 …'} aria-label="PGN" />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="primary" onClick={() => load(text)}>Open game</button>
        <label className="button">
          Open file
          <input type="file" accept=".pgn,application/x-chess-pgn,text/plain" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        <button onClick={() => load(OPERA_GAME)}>Try a sample game</button>
      </div>
      {choices && (
        <div className="choices">
          <p>This file has {choices.length} games. Pick one:</p>
          <ul>
            {choices.map((g, i) => (
              <li key={i}><button onClick={() => onOpen(g)}>{gameTitle(g.headers)}{g.headers.Date ? ` (${g.headers.Date})` : ""}</button></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
