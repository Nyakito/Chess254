import type Dexie from "dexie";

/**
 * Export and import of everything the app keeps, as one JSON file. The browser can clear its
 * storage at any time, so this is the way to keep my games, reviews and progress safe, or to
 * move them to another phone.
 *
 * Every table is included, read from the database itself, so a table added later can't be
 * left out by mistake. Import replaces what's on the device; it never merges.
 */
export const BACKUP_APP = "chess254";
export const BACKUP_FORMAT = 1;

export interface Backup {
  app: typeof BACKUP_APP;
  format: number;
  /** The database version it was made with. A newer one than this app knows is refused. */
  dbVersion: number;
  exportedAt: number;
  tables: Record<string, unknown[]>;
}

export interface BackupSummary {
  exportedAt: number;
  username: string | null;
  games: number;
  reviews: number;
}

export class BackupError extends Error {}

export async function buildBackup(db: Dexie, now = Date.now()): Promise<Backup> {
  const tables: Record<string, unknown[]> = {};
  await db.transaction("r", db.tables, async () => {
    for (const t of db.tables) tables[t.name] = await t.toArray();
  });
  return { app: BACKUP_APP, format: BACKUP_FORMAT, dbVersion: db.verno, exportedAt: now, tables };
}

/** Check a file before anything is replaced. Throws a BackupError that says what's wrong. */
export function checkBackup(db: Dexie, raw: unknown): Backup {
  const b = raw as Partial<Backup> | null;
  if (!b || typeof b !== "object" || b.app !== BACKUP_APP || typeof b.tables !== "object" || !b.tables) {
    throw new BackupError("That isn't a Chess +254 backup file.");
  }
  if (typeof b.format !== "number" || b.format > BACKUP_FORMAT || typeof b.dbVersion !== "number" || b.dbVersion > db.verno) {
    throw new BackupError("That backup comes from a newer version of the app. Update the app first, then import it.");
  }
  const known = new Map(db.tables.map((t) => [t.name, t]));
  for (const [name, rows] of Object.entries(b.tables)) {
    const table = known.get(name);
    if (!table) throw new BackupError(`That backup has data this app doesn't know ("${name}").`);
    if (!Array.isArray(rows)) throw new BackupError(`That backup is damaged ("${name}" isn't a list).`);
    const key = table.schema.primKey.keyPath;
    if (typeof key !== "string") continue;
    for (const r of rows) {
      if (!r || typeof r !== "object" || (r as Record<string, unknown>)[key] === undefined) {
        throw new BackupError(`That backup is damaged (a row in "${name}" has no ${key}).`);
      }
    }
  }
  return b as Backup;
}

export function summarize(b: Backup): BackupSummary {
  const sync = (b.tables.sync as { username?: string }[] | undefined)?.[0];
  return {
    exportedAt: b.exportedAt,
    username: sync?.username ?? null,
    games: b.tables.games?.length ?? 0,
    reviews: b.tables.reviews?.length ?? 0,
  };
}

/** Replace everything on the device with the backup, in one transaction: all or nothing. */
export async function restoreBackup(db: Dexie, b: Backup): Promise<void> {
  await db.transaction("rw", db.tables, async () => {
    for (const t of db.tables) {
      await t.clear();
      const rows = b.tables[t.name];
      if (rows?.length) await t.bulkPut(rows);
    }
  });
}

export function backupFilename(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `chess254-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}
