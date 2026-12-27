import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { Chess254DB } from "../../src/db";
import { BackupError, buildBackup, checkBackup, restoreBackup, summarize } from "../../src/lib/backup";

let n = 0;
const fresh = () => new Chess254DB(`backup-test-${n++}`);

/** One made-up row in every table. */
async function seed(db: Chess254DB) {
  await db.games.put({
    id: "g1", source: "chesscom", pgn: "1. e4 e5", endTime: 1, timeClass: "blitz", timeControl: "180", rated: true,
    white: { username: "SampleA" }, black: { username: "SampleB" }, userColor: "w", owner: "samplea", isNew: false, addedAt: 1,
  });
  await db.sync.put({ key: "sync", username: "SampleA" });
  await db.kv.put({ key: "puzzleRating", value: { rating: 1600, games: 3, history: [[0, 1600]] } });
  await db.reviews.put({ gameId: "g1", engine: "x", nodes: 1, positions: [], createdAt: 1, settingsVersion: 1, moves: [], accuracy: { w: 80, b: 70 } });
  await db.drills.put({ id: "g1:3", card: { due: new Date(5) } as never, due: 5, solved: 1, failed: 0 });
  await db.puzzleLog.put({ id: "p1", t: 2, solved: true, rating: 1500, mode: "rated" });
  await db.openingCards.put({ id: "italian:0", card: {} as never, due: 9, moves: "e4 e5", side: "w", name: "Italian", reps: 1, lapses: 0 });
}

describe("backup", () => {
  it("includes every table the database has", async () => {
    const db = fresh();
    const b = await buildBackup(db);
    expect(Object.keys(b.tables).sort()).toEqual(db.tables.map((t) => t.name).sort());
    expect(b.dbVersion).toBe(db.verno);
  });

  it("round trip: export, wipe, import gives back exactly the same data", async () => {
    const a = fresh();
    await seed(a);
    const b = JSON.parse(JSON.stringify(await buildBackup(a, 123)));
    for (const t of a.tables) expect(b.tables[t.name], t.name).toHaveLength(1);

    const other = fresh();
    await other.kv.put({ key: "left-over", value: 1 });
    await restoreBackup(other, checkBackup(other, b));
    for (const t of a.tables) {
      expect(JSON.parse(JSON.stringify(await other.table(t.name).toArray())), t.name).toEqual(b.tables[t.name]);
    }
    expect(await other.kv.get("left-over")).toBeUndefined();
    expect(summarize(b)).toEqual({ exportedAt: 123, username: "SampleA", games: 1, reviews: 1 });
  });

  it("refuses files that aren't a backup, are newer, or are damaged", async () => {
    const db = fresh();
    const good = JSON.parse(JSON.stringify(await buildBackup(db)));
    const bad = (patch: object) => () => checkBackup(db, { ...good, ...patch });
    expect(() => checkBackup(db, { hello: 1 })).toThrow(BackupError);
    expect(() => checkBackup(db, null)).toThrow(BackupError);
    expect(bad({ app: "other" })).toThrow("isn't a Chess +254 backup");
    expect(bad({ dbVersion: db.verno + 1 })).toThrow("newer version");
    expect(bad({ format: 99 })).toThrow("newer version");
    expect(bad({ tables: { ...good.tables, strange: [] } })).toThrow('"strange"');
    expect(bad({ tables: { ...good.tables, games: [{ pgn: "no id" }] } })).toThrow("has no id");
    expect(bad({ tables: { ...good.tables, kv: {} } })).toThrow("isn't a list");
  });

  it("a failed import changes nothing", async () => {
    const db = fresh();
    await seed(db);
    const before = await buildBackup(db, 1);
    // A row Dexie can't store (a key that isn't valid) fails the transaction part-way.
    const broken = { ...before, tables: { ...before.tables, games: [{ id: {} as never }] } };
    await expect(restoreBackup(db, broken as never)).rejects.toBeTruthy();
    expect(await db.games.count()).toBe(1);
    expect(await db.kv.count()).toBe(1);
  });
});
