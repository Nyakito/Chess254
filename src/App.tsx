import { useEffect, useState } from "react";
import { ImportScreen } from "./screens/ImportScreen";
import { ViewerScreen } from "./screens/ViewerScreen";
import { isMuted, setMuted } from "./lib/sound";
import type { ParsedGame } from "./lib/pgn";

const LAST_GAME = "chess254.lastPgn";

export function App() {
  const [game, setGame] = useState<ParsedGame | null>(() => restore());
  const [muted, setMutedState] = useState(isMuted());

  // Android's back button and the browser's back arrow leave the viewer instead of the app.
  useEffect(() => {
    const onPop = () => setGame(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function open(g: ParsedGame) {
    sessionStorage.setItem(LAST_GAME, JSON.stringify(g));
    history.pushState({ view: "game" }, "");
    setGame(g);
    window.scrollTo(0, 0);
  }
  function close() {
    sessionStorage.removeItem(LAST_GAME);
    if (history.state?.view === "game") history.back();
    else setGame(null);
  }

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href={import.meta.env.BASE_URL} onClick={(e) => { e.preventDefault(); close(); }}>
          <img src={`${import.meta.env.BASE_URL}icons/favicon-64.png`} alt="" width={28} height={28} />
          <span>Chess +254</span>
        </a>
        <button className="icon" aria-pressed={muted} aria-label={muted ? "Unmute sounds" : "Mute sounds"}
          onClick={() => { setMuted(!muted); setMutedState(!muted); }}>
          {muted ? "🔇" : "🔊"}
        </button>
      </header>
      <main>{game ? <ViewerScreen key={JSON.stringify(game.headers) + game.plies.length} game={game} onBack={close} /> : <ImportScreen onOpen={open} />}</main>
    </div>
  );
}

function restore(): ParsedGame | null {
  try {
    const raw = sessionStorage.getItem(LAST_GAME);
    return raw ? (JSON.parse(raw) as ParsedGame) : null;
  } catch {
    return null;
  }
}

