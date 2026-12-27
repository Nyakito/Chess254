import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { timeAgo } from "../lib/format";
import { navigate } from "../lib/router";
import { isMuted, setMuted } from "../lib/sound";
import { syncNow, useSyncStatus, scheduler } from "../sync/useSync";
import { backupFilename, BackupError, buildBackup, checkBackup, restoreBackup, summarize, type Backup } from "../lib/backup";
import { saveFile } from "../lib/saveFile";
import { isInstalled, useInstallOffer } from "../lib/install";
import { reviewQueue } from "../review/queue";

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

      <InstallPanel />

      <BackupPanel />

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

/** Export everything to one file, or replace everything from one. */
function BackupPanel() {
  const [busy, setBusy] = useState<"export" | "import" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);

  async function exportAll() {
    setBusy("export"); setError(null); setNote(null);
    try {
      const b = await buildBackup(db);
      const blob = new Blob([JSON.stringify(b)], { type: "application/json" });
      const how = await saveFile(blob, backupFilename(), "My Chess +254 backup");
      const s = summarize(b);
      if (how !== "cancelled") setNote(`Saved ${s.games} game${s.games === 1 ? "" : "s"} and ${s.reviews} review${s.reviews === 1 ? "" : "s"}, ${(blob.size / 1e6).toFixed(1)} MB.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't make the backup.");
    } finally {
      setBusy(null);
    }
  }

  async function pick(f: File | undefined) {
    if (!f) return;
    setError(null); setNote(null);
    try {
      setPending(checkBackup(db, JSON.parse(await f.text())));
    } catch (e) {
      setError(e instanceof BackupError ? e.message : "That file couldn't be read as a backup.");
    }
  }

  async function restore(b: Backup) {
    setBusy("import");
    try {
      reviewQueue.pause();
      while (scheduler.busy) await new Promise((r) => setTimeout(r, 200));
      await restoreBackup(db, b);
      // Start fresh, so nothing on screen still shows the old data.
      location.hash = "#/";
      location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't import the backup. Nothing was changed.");
      setBusy(null);
      setPending(null);
    }
  }

  const s = pending && summarize(pending);
  return (
    <div className="panel" data-testid="backup">
      <h3>Your data</h3>
      <p className="muted small">Save everything (games, reviews, puzzle rating, lessons and openings) as one file, to keep it safe or move it to another phone.</p>
      <div className="row">
        <button className="primary" disabled={!!busy} onClick={() => void exportAll()}>{busy === "export" ? "Saving…" : "Export my data"}</button>
        <label className={`button ${busy ? "disabled" : ""}`}>
          Import a backup
          <input type="file" accept=".json,application/json" hidden disabled={!!busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
      {note && <p className="small" role="status">{note}</p>}
      {error && <p className="error small" role="alert">{error}</p>}
      {s && (
        <div className="confirm" role="dialog" aria-label="Replace data">
          <p>Replace everything on this device with this backup?</p>
          <p className="muted small">
            From {new Date(s.exportedAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
            {s.username ? `, ${s.username}` : ""}: {s.games} game{s.games === 1 ? "" : "s"}, {s.reviews} review{s.reviews === 1 ? "" : "s"}.
            What's on this device now will be gone.
          </p>
          <div className="row">
            <button className="danger" disabled={!!busy} onClick={() => void restore(pending!)}>{busy === "import" ? "Importing…" : "Replace my data"}</button>
            <button className="link" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** In a browser: install the web app, or get the Android app. Hidden once installed. */
function InstallPanel() {
  const install = useInstallOffer();
  if (isInstalled()) return null;
  return (
    <div className="panel">
      <h3>Install the app</h3>
      <p className="muted small">Installed, it opens like any app, works offline and is less likely to lose its data.</p>
      <div className="row">
        {install && <button className="primary" onClick={() => void install()}>Install app</button>}
        <a className="button" href="https://github.com/Nyakito/Chess254/releases/latest/download/Chess254.apk">Android app (APK)</a>
      </div>
      {!install && <p className="muted small">In Chrome you can also choose ⋮ → Install app.</p>}
    </div>
  );
}
