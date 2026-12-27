// Copies the lite single-threaded Stockfish build from node_modules into public/engine/,
// so the served engine always matches the installed npm version. The copies are git-ignored.
import { copyFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const src = "node_modules/stockfish/bin";
const dest = "public/engine";
if (!existsSync(src)) {
  console.warn("stockfish not installed yet; skipping engine copy");
  process.exit(0);
}
const files = readdirSync(src).filter((f) => /^stockfish-\d+-lite-single\.(js|wasm)$/.test(f));
if (files.length !== 2) throw new Error(`expected one lite-single .js and .wasm, found: ${files.join(", ")}`);
mkdirSync(dest, { recursive: true });
// Serve under a fixed name so the app needn't know the version. The .js finds its .wasm by
// swapping the extension on its own URL, so both files must share the same base name.
for (const f of files) copyFileSync(join(src, f), join(dest, f.replace(/^stockfish-\d+-/, "stockfish-")));
// Stockfish is GPLv3: ship its licence with the engine.
copyFileSync("node_modules/stockfish/Copying.txt", join(dest, "STOCKFISH-COPYING.txt"));
console.log(`copied ${files.join(", ")} to ${dest} as stockfish-lite-single.*`);
