import { registerPlugin } from "@capacitor/core";
import { db } from "../db";
import { isNative } from "./native";
import { navigate } from "./router";

/**
 * Games shared to the app from another app: the chess.com app, a file manager, WhatsApp.
 * - Installed web app: the manifest's share_target opens the app with ?text=…&url=…
 * - Android app: the ShareIn plugin (android/…/ShareInPlugin.java) hands over the text.
 * A PGN opens on the paste screen, which reviews it. A chess.com game link opens that game if
 * it has been synced.
 */
interface ShareInPlugin {
  take(): Promise<{ text?: string | null }>;
  addListener(event: "shared", cb: (d: { text: string }) => void): Promise<unknown>;
}
const ShareIn = registerPlugin<ShareInPlugin>("ShareIn");

let pending: string | null = null;
/** For the paste screen: the shared text, once. */
export function takeSharedText(): string | null {
  const t = pending;
  pending = null;
  return t;
}

/** A chess.com game id from a link such as https://www.chess.com/game/live/123456789. */
export function chessComGameId(text: string): string | null {
  const m = text.match(/chess\.com\/(?:[a-z]{2}\/)?(?:game\/(?:live|daily)|live\/game|daily\/game|analysis\/game\/(?:live|daily))\/(\d+)/i);
  return m ? m[1] : null;
}

const looksLikePgn = (t: string) => /\[\s*\w+\s+"/.test(t) || /\b1\.\s*[a-hNBRQKO]/.test(t);

export async function handleShared(text: string) {
  const id = chessComGameId(text);
  if (id && !looksLikePgn(text)) {
    const game = (await db.games.toArray()).find((g) => g.url && chessComGameId(g.url) === id);
    if (game) return navigate(`review/${encodeURIComponent(game.id)}`);
  }
  pending = text;
  // Replace, then set: so the paste screen mounts fresh even if it's already open.
  navigate("", true);
  setTimeout(() => navigate("paste"), 0);
}

/** Call once at start-up. */
export function listenForShares() {
  if (isNative()) {
    void ShareIn.addListener("shared", (d) => void handleShared(d.text));
    void ShareIn.take().then((r) => { if (r.text) void handleShared(r.text); }).catch(() => {});
    return;
  }
  const q = new URLSearchParams(location.search);
  const parts = ["text", "url", "title"].map((k) => q.get(k)).filter((v): v is string => !!v);
  if (!parts.length) return;
  // Clear the query, so a reload doesn't open the share again.
  history.replaceState(null, "", location.pathname + location.hash);
  void handleShared(parts.find(looksLikePgn) ?? parts.join("\n"));
}
