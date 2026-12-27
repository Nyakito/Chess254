import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";
import { Engine } from "../../src/engine/engine";

/** The same lite single-threaded Stockfish build the app uses, run as a Node child process. */
export function createNodeEngine(): Engine {
  const require = createRequire(import.meta.url);
  const path: string = require("stockfish").findEngine("lite-single");
  const child = spawn(process.execPath, [path], { stdio: "pipe" });
  const rl = createInterface({ input: child.stdout });
  const listeners: ((l: string) => void)[] = [];
  rl.on("line", (l) => listeners.forEach((cb) => cb(l)));
  return new Engine({
    send: (c) => child.stdin.write(c + "\n"),
    onLine: (cb) => listeners.push(cb),
    terminate: () => child.kill(),
  });
}
