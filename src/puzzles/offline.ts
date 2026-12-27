import { isNative } from "../lib/native";
import { PUZZLE_CACHE, puzzleUrl, type PuzzleMeta } from "./puzzles";

/** On the phone app every puzzle file ships inside the APK, so there is nothing to download. */
export const puzzlesBundled = () => isNative();

export const puzzleFiles = (meta: PuzzleMeta) => ["meta.json", ...meta.bands.filter((b) => b.count > 0).map((b) => `r${b.from}.json`)];

export const downloadBytes = (meta: PuzzleMeta) => meta.bands.reduce((n, b) => n + b.bytes, 0);

/** How many puzzle files are saved for offline use. */
export async function offlineCount(meta: PuzzleMeta): Promise<number> {
  if (typeof caches === "undefined") return 0;
  const cache = await caches.open(PUZZLE_CACHE);
  const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  return puzzleFiles(meta).filter((f) => have.has(new URL(puzzleUrl(f), location.href).pathname)).length;
}

/** Save every puzzle file in the same cache the service worker reads, a few at a time. */
export async function downloadAll(meta: PuzzleMeta, onProgress: (done: number, total: number) => void): Promise<void> {
  const cache = await caches.open(PUZZLE_CACHE);
  const files = puzzleFiles(meta);
  let done = 0;
  const queue = files.slice();
  async function worker() {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const url = puzzleUrl(f);
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) throw new Error(`Couldn't download ${f} (${res.status}).`);
      await cache.put(url, res);
      onProgress(++done, files.length);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
}
