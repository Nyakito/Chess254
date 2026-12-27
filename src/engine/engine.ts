import { parseBestMove, parseInfo, parseSpinOption, type PvLine } from "./uci";

/** How the engine is reached: a Web Worker in the browser, a child engine in tests. */
export interface Transport {
  send(cmd: string): void;
  onLine(cb: (line: string) => void): void;
  terminate(): void;
}

export interface SearchOptions {
  /** Fixed node count: repeatable results, used for reviews. */
  nodes?: number;
  depth?: number;
  movetime?: number;
  multipv?: number;
  /**
   * Clear the hash table first. Needed for repeatable reviews: without it, what earlier
   * searches left in the hash changes the result of a fixed-node search.
   */
  fresh?: boolean;
  /**
   * Play weaker, for games against the engine. Leave it out for full strength: every search
   * without it resets the engine, so a weak game can never weaken a later review.
   */
  strength?: Strength;
  /** Called as the search deepens, with the current lines sorted by multipv. */
  onUpdate?: (lines: PvLine[]) => void;
  signal?: AbortSignal;
}

export interface SearchResult {
  lines: PvLine[];
  bestmove: string | null;
  cancelled: boolean;
}

/** Stockfish's own strength settings. `skill` is Skill Level 0-20; `elo` turns on UCI_LimitStrength. */
export interface Strength {
  skill?: number;
  elo?: number;
}

interface Job {
  fen: string;
  opts: SearchOptions;
  resolve: (r: SearchResult) => void;
  lines: Map<number, PvLine>;
  cancelled: boolean;
}

/**
 * A UCI engine that runs one search at a time. Searches queue up; aborting the current one
 * sends `stop` and still waits for its `bestmove`, so a late reply can never be mistaken
 * for the next search's answer.
 */
export class Engine {
  readonly ready: Promise<void>;
  name = "";
  readonly spinOptions = new Map<string, { min: number; max: number; def: number }>();

  private queue: Job[] = [];
  private current: Job | null = null;
  private multipv = 1;
  /** The strength options last sent, so they are only sent when they change. */
  private skill = 20;
  private elo: number | null = null;
  private markReady!: () => void;
  private uciDone = false;

  constructor(private transport: Transport) {
    this.ready = new Promise((res) => (this.markReady = res));
    transport.onLine((line) => this.handle(line));
    transport.send("uci");
  }

  analyse(fen: string, opts: SearchOptions = {}): Promise<SearchResult> {
    return new Promise((resolve) => {
      const job: Job = { fen, opts, resolve, lines: new Map(), cancelled: false };
      if (opts.signal?.aborted) return resolve({ lines: [], bestmove: null, cancelled: true });
      opts.signal?.addEventListener("abort", () => this.cancel(job), { once: true });
      this.queue.push(job);
      void this.ready.then(() => this.next());
    });
  }

  /** Cancel every queued and running search. */
  cancelAll(): void {
    for (const j of [...this.queue]) this.cancel(j);
    if (this.current) this.cancel(this.current);
  }

  terminate(): void {
    this.cancelAll();
    this.transport.terminate();
  }

  private cancel(job: Job) {
    if (job.cancelled) return;
    job.cancelled = true;
    const i = this.queue.indexOf(job);
    if (i >= 0) {
      this.queue.splice(i, 1);
      job.resolve({ lines: [], bestmove: null, cancelled: true });
    } else if (job === this.current) {
      this.transport.send("stop"); // resolves when its bestmove arrives
    }
  }

  private next() {
    if (this.current || !this.uciDone) return;
    const job = this.queue.shift();
    if (!job) return;
    this.current = job;
    const mpv = job.opts.multipv ?? 1;
    if (mpv !== this.multipv) {
      this.transport.send(`setoption name MultiPV value ${mpv}`);
      this.multipv = mpv;
    }
    const skill = job.opts.strength?.skill ?? 20;
    const elo = job.opts.strength?.elo ?? null;
    if (skill !== this.skill) {
      this.transport.send(`setoption name Skill Level value ${skill}`);
      this.skill = skill;
    }
    if (elo !== this.elo) {
      if (elo === null) this.transport.send("setoption name UCI_LimitStrength value false");
      else {
        if (this.elo === null) this.transport.send("setoption name UCI_LimitStrength value true");
        this.transport.send(`setoption name UCI_Elo value ${elo}`);
      }
      this.elo = elo;
    }
    if (job.opts.fresh) this.transport.send("ucinewgame");
    this.transport.send(`position fen ${job.fen}`);
    const { nodes, depth, movetime } = job.opts;
    const limit = nodes ? `nodes ${nodes}` : depth ? `depth ${depth}` : movetime ? `movetime ${movetime}` : "depth 18";
    this.transport.send(`go ${limit}`);
  }

  private handle(line: string) {
    if (!this.uciDone) {
      if (line.startsWith("id name ")) this.name = line.slice(8).trim();
      const opt = parseSpinOption(line);
      if (opt) this.spinOptions.set(opt.name, opt);
      if (line === "uciok") this.transport.send("isready");
      if (line === "readyok") {
        this.uciDone = true;
        this.markReady();
        this.next();
      }
      return;
    }
    const job = this.current;
    if (!job) return;
    const info = parseInfo(line);
    if (info) {
      job.lines.set(info.multipv, info);
      if (!job.cancelled) job.opts.onUpdate?.(sorted(job.lines));
      return;
    }
    const best = parseBestMove(line);
    if (best !== undefined) {
      this.current = null;
      job.resolve({ lines: sorted(job.lines), bestmove: best, cancelled: job.cancelled });
      this.next();
    }
  }
}

function sorted(lines: Map<number, PvLine>): PvLine[] {
  return [...lines.values()].sort((a, b) => a.multipv - b.multipv);
}

/** The browser engine: lite single-threaded Stockfish in a Web Worker, so the page never freezes. */
export function createWorkerEngine(): Engine {
  const worker = new Worker(`${import.meta.env.BASE_URL}engine/stockfish-lite-single.js`);
  const listeners: ((l: string) => void)[] = [];
  worker.onmessage = (e: MessageEvent) => {
    const data = typeof e.data === "string" ? e.data : String(e.data);
    for (const l of data.split("\n")) if (l) listeners.forEach((cb) => cb(l));
  };
  return new Engine({
    send: (c) => worker.postMessage(c),
    onLine: (cb) => listeners.push(cb),
    terminate: () => worker.terminate(),
  });
}

let shared: Engine | null = null;
/** One engine for the whole app: loading the wasm again for each screen would waste memory. */
export function getEngine(): Engine {
  return (shared ??= createWorkerEngine());
}
