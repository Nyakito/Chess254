import { useState } from "react";
import { db } from "../db";
import { navigate } from "../lib/router";
import { ChessComError, fetchPlayer, type ChessComPlayer } from "../sync/chesscom";
import { syncNow } from "../sync/useSync";

const fetcher = (u: string, i?: RequestInit) => fetch(u, i);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Ask for a chess.com username (never a password), show the profile and ask "Is this you?". */
export function ConnectScreen() {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<ChessComPlayer | null>(null);

  async function look(e: React.FormEvent) {
    e.preventDefault();
    const u = name.trim();
    if (!/^[A-Za-z0-9_-]{3,25}$/.test(u)) return setError("chess.com usernames are 3 to 25 letters, numbers, - or _.");
    setBusy(true);
    setError(null);
    try {
      setFound(await fetchPlayer(u, fetcher, sleep));
    } catch (err) {
      setError(err instanceof ChessComError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!found) return;
    await db.sync.put({ key: "sync", username: found.username });
    // Ask the browser not to clear our data when storage runs low.
    const persisted = (await navigator.storage?.persist?.().catch(() => false)) ?? false;
    await db.kv.put({ key: "persisted", value: persisted });
    navigate("games", true);
    void syncNow();
  }

  return (
    <section className="panel narrow connect">
      <h2>Connect chess.com</h2>
      {!found ? (
        <form onSubmit={look}>
          <p className="muted">Enter your chess.com username. Chess +254 only reads your public games. It never asks for a password.</p>
          <label className="field">
            <span>Username</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false}
              autoComplete="username" inputMode="text" placeholder="your_username" aria-label="chess.com username" />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary wide" disabled={busy || !name.trim()}>{busy ? <><span className="spinner" /> Looking up…</> : "Find my profile"}</button>
        </form>
      ) : (
        <div className="profile">
          <div className="profile-card">
            {found.avatar ? <img src={found.avatar} alt="" width={64} height={64} /> : <div className="avatar-blank" aria-hidden="true">{found.username[0]?.toUpperCase()}</div>}
            <div>
              <strong>{found.title ? <span className="title-chip">{found.title}</span> : null}{found.username}</strong>
              {found.name && <div className="muted">{found.name}</div>}
              {found.joined && <div className="muted small">Joined {new Date(found.joined * 1000).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</div>}
            </div>
          </div>
          <p><strong>Is this you?</strong></p>
          <div className="row">
            <button className="primary" onClick={confirm}>Yes, that's me</button>
            <button onClick={() => setFound(null)}>No, try again</button>
          </div>
        </div>
      )}
    </section>
  );
}
