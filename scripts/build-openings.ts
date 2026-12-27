// Converts data/openings/*.tsv (lichess-org/chess-openings, CC0) into public/data/openings.json
// (positions, for Book and opening names) and public/data/opening-lines.json (named lines, to browse).
// Runs before dev and build; the output is generated, so it isn't committed.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { buildOpeningIndex, buildOpeningLines } from "../src/review/openings.ts";

const dir = "data/openings";
const tsvs = readdirSync(dir).filter((f) => f.endsWith(".tsv")).sort().map((f) => readFileSync(`${dir}/${f}`, "utf8"));
const index = buildOpeningIndex(tsvs);
mkdirSync("public/data", { recursive: true });
writeFileSync("public/data/openings.json", JSON.stringify(index));
const lines = buildOpeningLines(tsvs);
writeFileSync("public/data/opening-lines.json", JSON.stringify(lines));
console.log(`openings: ${Object.keys(index).length} positions, ${lines.length} lines`);
