import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { OPERA_GAME } from "../../src/lib/samples";
import { REVIEW_SETTINGS } from "../../src/review/settings";

const DAY = 86_400_000;
const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** A made-up backup: a public sample game reviewed a few times, puzzles, and a 3-day streak. */
function sampleBackup() {
  const now = Date.now();
  const games = [0, 1, 2, 3].map((i) => ({
    id: `sample-${i}`, source: "chesscom", pgn: OPERA_GAME, endTime: now - (4 - i) * DAY, timeClass: "blitz", timeControl: "180", rated: true,
    white: { username: "SampleUser", rating: 1200 }, black: { username: `Rival${i}`, rating: 1210 }, userColor: "w", owner: "sampleuser", isNew: false, addedAt: now,
  }));
  const reviews = games.map((g, i) => ({ gameId: g.id, engine: "test", nodes: 1, positions: [], createdAt: now, settingsVersion: REVIEW_SETTINGS.version, moves: [], accuracy: { w: 60 + i * 8, b: 50 } }));
  const puzzleLog = [
    ...Array.from({ length: 5 }, (_, i) => ({ id: `pin${i}`, t: now - DAY, solved: false, rating: 1300, mode: "rated", themes: ["pin", "middlegame"] })),
    ...Array.from({ length: 5 }, (_, i) => ({ id: `fork${i}`, t: now - DAY, solved: true, rating: 1300, mode: "rated", themes: ["fork"] })),
  ];
  return {
    app: "chess254", format: 1, dbVersion: 4, exportedAt: now,
    tables: {
      games, reviews, puzzleLog, drills: [], openingCards: [],
      sync: [{ key: "sync", username: "SampleUser", lastSuccess: now }],
      kv: [
        { key: "puzzleRating", value: { rating: 1540, games: 10, history: [[now - 3 * DAY, 1500], [now - 2 * DAY, 1480], [now - DAY, 1540]] } },
        { key: "activityDays", value: [dayKey(now - 2 * DAY), dayKey(now - DAY), dayKey(now)] },
        { key: "activityBackfilled", value: true },
      ],
    },
  };
}

test("import a backup, see progress, and export it again", async ({ page }) => {
  // The imported username would sync: keep this test off chess.com, with no games to add.
  await page.route("**/api.chess.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ archives: [] }) }));
  await page.goto("./#/settings");
  const backup = sampleBackup();
  await page.getByTestId("backup").locator('input[type="file"]').setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByRole("dialog", { name: "Replace data" })).toContainText("SampleUser: 4 games, 4 reviews");
  await page.getByRole("button", { name: "Replace my data" }).click();
  await page.waitForURL(/#\/$/);
  await expect(page.locator(".hero-name")).toHaveText("SampleUser");

  await page.goto("./#/progress");
  await expect(page.getByTestId("streak")).toContainText("3 days");
  await expect(page.getByTestId("streak")).toContainText("Done for today.");
  await expect(page.getByText("Average of the last 4: 72%")).toBeVisible();
  await expect(page.locator(".weak")).toHaveCount(1);
  await expect(page.locator(".weak").first()).toContainText("Pin");
  await expect(page.locator(".weak").first()).toContainText("0 of 5 solved");
  await page.locator(".weak").first().getByRole("button", { name: "Practise this" }).click();
  await expect(page).toHaveURL(/#\/puzzles\/theme\/pin$/);

  // Export: the file has every table and the same games.
  await page.goto("./#/settings");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export my data" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^chess254-backup-\d{4}-\d\d-\d\d\.json$/);
  const saved = JSON.parse(readFileSync((await download.path())!, "utf8"));
  expect(saved.app).toBe("chess254");
  expect(saved.tables.games).toHaveLength(4);
  expect(Object.keys(saved.tables).sort()).toEqual(["drills", "games", "kv", "openingCards", "puzzleLog", "reviews", "sync"]);
  await expect(page.getByRole("status")).toContainText("Saved 4 games and 4 reviews");
});

test("a file that isn't a backup is refused and nothing changes", async ({ page }) => {
  await page.goto("./#/settings");
  await page.getByTestId("backup").locator('input[type="file"]').setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByRole("alert")).toHaveText("That isn't a Chess +254 backup file.");
  await expect(page.getByRole("dialog", { name: "Replace data" })).toHaveCount(0);
});
