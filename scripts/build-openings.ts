// Converts data/openings/*.tsv (lichess-org/chess-openings, CC0) into public/data/openings.json.
// Runs before dev and build; the output is generated, so it isn't committed.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { buildOpeningIndex } from "../src/review/openings.ts";

const dir = "data/openings";
const tsvs = readdirSync(dir).filter((f) => f.endsWith(".tsv")).sort().map((f) => readFileSync(`${dir}/${f}`, "utf8"));
const index = buildOpeningIndex(tsvs);
mkdirSync("public/data", { recursive: true });
writeFileSync("public/data/openings.json", JSON.stringify(index));
console.log(`openings: ${Object.keys(index).length} positions`);
