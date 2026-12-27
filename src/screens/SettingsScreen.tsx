import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { timeAgo } from "../lib/format";
import { navigate } from "../lib/router";
import { isMuted, setMuted } from "../lib/sound";
import { syncNow, useSyncStatus } from "../sync/useSync";

/** Remove a user's synced games and their reviews from this device. Pasted games stay. */
async function removeUserData(owner: string) {
  await db.transaction("rw", db.games, db.reviews, async () => {
    const ids = await db.games.where("owner").equals(owner).filter((g) => g.source === "chesscom").primaryKeys();
    await db.reviews.bulkDelete(ids);
    await db.games.bulkDelete(ids);
  });
}

export function SettingsScreen() {
  const sync = useLiveQuery(() => db.sync.get("sync"), []);
  const persisted = useLiveQuery(() => db.kv.get("persisted"), []);
  const rating = useLiveQuery(async () => (await db.kv.get("rating")) ?? null, []);
  const status = useSyncStatus();
  const [leaving, setLeaving] = useState<"change" | "disconnect" | null>(null);
  const [muted, setM] = useState(isMuted());

  async function leave(remove: boolean) {
    if (!sync) return;
    if (remove) await removeUserData(sync.username.toLowerCase());
    await db.sync.delete("sync");
    setLeaving(null);
    navigate(leaving === "change" ? "connect" : "", true);
  }

  return (
    <section className="narrow settings">
      <h2>Settings</h2>
      <div className="panel">
        <h3>chess.com</h3>
        {sync ? (
          <>
            <p>Connected as <strong>{sync.username}</strong>.</p>
            <p className="muted small">{sync.lastSuccess ? `Last synced ${timeAgo(sync.lastSuccess)}.` : "Not synced yet."}{sync.lastError ? ` Last error: ${sync.lastError}` : ""}</p>
            <div className="row">
              <button className="primary" disabled={status.busy} onClick={() => void syncNow()}>{status.busy ? "Syncing…" : "Sync now"}</button>
              <button onClick={() => setLeaving("change")}>Change username</button>
              <button onClick={() => setLeaving("disconnect")}>Disconnect</button>
            </div>
            {leaving && (
              <div className="confirm" role="dialog" aria-label="Keep or remove data">
                <p>Keep <strong>{sync.username}</strong>'s games and reviews on this device?</p>
                <div className="row">
                  <button onClick={() => void leave(false)}>Keep them</button>
                  <button className="danger" onClick={() => void leave(true)}>Remove them</button>
                  <button className="link" onClick={() => setLeaving(null)}>Cancel</button>
                </div>
              </div>
            )}
          </>
        ) : (
          <button className="primary" onClick={() => navigate("connect")}>Connect a username</button>
        )}
      </div>

      <div className="panel">
        <h3>Your rating</h3>
        <p className="muted small">Used when a game has no rating, for example some pasted PGNs.</p>
        <RatingInput saved={rating === undefined ? undefined : ((rating?.value as number | undefined) ?? 1200)} />
      </div>

      <div className="panel">
        <h3>Sound</h3>
        <label className="toggle">
          <input type="checkbox" checked={!muted} onChange={(e) => { setMuted(!e.target.checked); setM(!e.target.checked); }} />
          <span>Move sounds and read-aloud</span>
        </label>
      </div>

      <div className="panel">
        <h3>Storage</h3>
        <p className="muted small">
          Everything is stored on this device only.{" "}
          {persisted?.value === true ? "The browser has agreed to keep it when storage runs low."
            : persisted?.value === false ? "The browser may clear it if storage runs low. Installing the app usually helps."
            : ""}
        </p>
      </div>

      <button className="link" onClick={() => navigate("about")}>About Chess +254 →</button>
    </section>
  );
}

/**
 * Free typing: the box can be cleared and any number typed. It's saved when it's a sensible
 * rating (100 to 3500), and an unfinished value goes back to the saved one on leaving the box.
 */
function RatingInput({ saved }: { saved: number | undefined }) {
  // null until I type: then what I type stays, whatever the saved value does meanwhile.
  const [typed, setTyped] = useState<string | null>(null);
  const draft = typed ?? (saved === undefined ? "" : String(saved));
  const setDraft = setTyped;
  const n = Number(draft);
  const valid = saved === undefined && typed === null || draft.trim() !== "" && Number.isInteger(n) && n >= 100 && n <= 3500;
  return (
    <>
      <input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={4} aria-label="Your rating"
        value={draft} aria-invalid={!valid}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "");
          setDraft(v);
          const x = Number(v);
          if (v && x >= 100 && x <= 3500) void db.kv.put({ key: "rating", value: x });
        }}
        onBlur={() => { if (!valid) setDraft(null); }} />
      {!valid && <p className="muted small">Enter a rating from 100 to 3500.</p>}
    </>
  );
}
