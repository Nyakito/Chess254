import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Color } from "../db";
import { PgnError, gameTitle, parseGame, splitPgn, type ParsedGame } from "../lib/pgn";
import { savePastedGame, sideFromNames } from "../lib/pasteGame";
import { navigate } from "../lib/router";
import { OPERA_GAME } from "../lib/samples";
import { chessComGameId, takeSharedText } from "../lib/share";

/** Paste a PGN or open a .pgn file. Works with no internet, even if syncing fails. */
export function PasteScreen() {
  const sync = useLiveQuery(() => db.sync.get("sync"), []);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [choices, setChoices] = useState<{ pgn: string; game: ParsedGame }[] | null>(null);
  const [askSide, setAskSide] = useState<{ pgn: string; game: ParsedGame } | null>(null);

  async function open(pgn: string, game: ParsedGame, side?: Color) {
    const s = side ?? sideFromNames(game, sync?.username);
    if (!s) return setAskSide({ pgn, game });
    const id = await savePastedGame(pgn, game, s, sync?.username);
    navigate(`review/${encodeURIComponent(id)}`);
  }

  function load(raw: string) {
    setError(null);
    setChoices(null);
    setAskSide(null);
    const parts = splitPgn(raw);
    if (parts.length === 0) return setError("Paste a game first.");
    const games: { pgn: string; game: ParsedGame }[] = [];
    let firstError: string | null = null;
    for (const pgn of parts) {
      try {
        games.push({ pgn, game: parseGame(pgn) });
      } catch (e) {
        firstError ??= e instanceof PgnError ? e.message : "Couldn't read that PGN.";
      }
    }
    if (games.length === 0) return setError(firstError);
    if (games.length === 1) return void open(games[0].pgn, games[0].game);
    setChoices(games);
  }

  // A game shared from another app lands here.
  useEffect(() => {
    const t = takeSharedText();
    if (!t) return;
    setText(t);
    if (chessComGameId(t) && splitPgn(t).every((p) => !/\d\.\s*\S/.test(p))) {
      setError("That's a link to a chess.com game that isn't on this device yet. Sync your games and share it again, or in the chess.com app share the game's PGN instead.");
      return;
    }
    load(t);
    // Once, when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 5_000_000) return setError("That file is too large. Export just the games you want to review.");
    const t = await f.text();
    setText(t);
    load(t);
  }

  if (askSide) {
    const h = askSide.game.headers;
    return (
      <section className="panel narrow">
        <h2>Which side did you play?</h2>
        <p className="muted">{gameTitle(h)}</p>
        <div className="row">
          <button className="side-pick" onClick={() => open(askSide.pgn, askSide.game, "w")}><span className="swatch white" /> {h.White && h.White !== "?" ? h.White : "White"}</button>
          <button className="side-pick" onClick={() => open(askSide.pgn, askSide.game, "b")}><span className="swatch black" /> {h.Black && h.Black !== "?" ? h.Black : "Black"}</button>
        </div>
        <button className="link" onClick={() => setAskSide(null)}>← Back</button>
      </section>
    );
  }

  return (
    <section className="panel narrow import">
      <h2>Review a PGN</h2>
      <p className="muted">Paste a PGN, or open a <code>.pgn</code> file. This works offline. Pasted games can be reviewed but don't count in weekly stats.</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} spellCheck={false}
        placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 …'} aria-label="PGN" />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="primary" onClick={() => load(text)}>Review game</button>
        <label className="button">
          Open file
          <input type="file" accept=".pgn,application/x-chess-pgn,application/vnd.chess-pgn,text/plain" hidden onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        <button onClick={() => load(OPERA_GAME)}>Try a sample game</button>
      </div>
      {choices && (
        <div className="choices">
          <p>This file has {choices.length} games. Pick one:</p>
          <ul>
            {choices.map((c, i) => (
              <li key={i}><button onClick={() => open(c.pgn, c.game)}>{gameTitle(c.game.headers)}{c.game.headers.Date ? ` (${c.game.headers.Date})` : ""}</button></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
