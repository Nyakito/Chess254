import { expect, test, type Page } from "@playwright/test";

// Puzzle files are mocked with hand-made positions, checked with chess.js. The service worker
// is blocked so every request reaches the mock.
test.use({ serviceWorkers: "block" });

// White solves: after 1...a6, 2.Rxd8 Rxd8 3.Rxd8#.
const BACK_RANK = ["p1", "3r1rk1/p4ppp/8/8/8/8/3R1PPP/3R2K1 b - - 0 1", "a7a6 d2d8 f8d8 d1d8", 1500, [0, 1]];
// Black solves: after 1.b3, Qe1# is listed, Ra1# is also mate.
const BLACK_MATE = ["p2", "r5k1/5ppp/4q3/8/8/8/1P3PPP/6K1 w - - 0 1", "b2b3 e6e1", 1480, [2]];

async function mockPuzzles(page: Page) {
  const meta = { source: "test", themes: ["backRankMate", "mateIn2", "mateIn1"], step: 100, total: 2, bands: [{ from: 1400, count: 1, bytes: 1_200_000 }, { from: 1500, count: 1, bytes: 1_300_000 }] };
  await page.route("**/puzzles/*.json", (route) => {
    const file = route.request().url().split("/").pop();
    if (file === "meta.json") return route.fulfill({ json: meta });
    if (file === "r1400.json") return route.fulfill({ json: [BLACK_MATE] });
    if (file === "r1500.json") return route.fulfill({ json: [BACK_RANK] });
    return route.fulfill({ status: 404, json: {} });
  });
}

const sq = (page: Page, s: string) => page.locator(`[data-square="${s}"]`);

/** True when a1 is drawn below a8: White at the bottom. */
async function whiteAtBottom(page: Page) {
  const a1 = (await sq(page, "a1").boundingBox())!, a8 = (await sq(page, "a8").boundingBox())!;
  return a1.y > a8.y;
}

test("rated puzzle: the first move plays itself, replies play themselves, rating rises", async ({ page }) => {
  await mockPuzzles(page);
  await page.goto("./#/puzzles");
  await expect(page.getByTestId("puzzle-rating")).toHaveText("1500");
  await expect(page.getByText("2 puzzles, about 2.5 MB of storage")).toBeVisible();
  await page.getByRole("button", { name: "Play rated puzzles" }).click();

  const board = page.getByTestId("board");
  // The opponent's 1...a6 is played for me, and I play White from the bottom.
  await expect(board).toHaveAttribute("data-fen", "3r1rk1/5ppp/p7/8/8/8/3R1PPP/3R2K1 w - - 0 2");
  expect(await whiteAtBottom(page)).toBe(true);
  await expect(page.locator(".puzzle-card")).toContainText("White to move");

  await sq(page, "d2").click();
  await sq(page, "d8").click();
  // Black's recapture plays itself.
  await expect(board).toHaveAttribute("data-fen", /^3r2k1\/5ppp\/p7\/8\/8\/8\/5PPP\/3R2K1 w/);
  await sq(page, "d1").click();
  await sq(page, "d8").click();
  await expect(page.locator(".puzzle-card.solved")).toContainText("Solved!");
  await expect(page.getByTestId("rating-change")).toHaveText("Rating 1500 → 1530 (+30)");
  // The full solution is listed and can be stepped through.
  await expect(page.locator(".solution-line .line-chip")).toHaveText(["Start", "2. Rxd8", "Rxd8", "3. Rxd8#"]);
  await page.locator(".solution-line .line-chip", { hasText: "Start" }).click();
  await expect(board).toHaveAttribute("data-fen", BACK_RANK[1] as string);

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("puzzle-rating")).toHaveText("1530");
  // A puzzle counts for the daily streak.
  await page.goto("./#/progress");
  await expect(page.getByTestId("streak")).toContainText("1 day");
});

test("theme puzzle as Black: board flipped, and a different checkmate counts", async ({ page }) => {
  await mockPuzzles(page);
  await page.goto("./#/puzzles/theme/mateIn1");
  const board = page.getByTestId("board");
  await expect(board).toHaveAttribute("data-fen", "r5k1/5ppp/4q3/8/8/1P6/5PPP/6K1 b - - 0 1");
  expect(await whiteAtBottom(page)).toBe(false);
  await expect(page.locator(".puzzle-card")).toContainText("Black to move");
  // Ra1# instead of the listed Qe1#.
  await sq(page, "a8").click();
  await sq(page, "a1").click();
  await expect(page.locator(".puzzle-card.solved")).toContainText("Solved!");
});

test("a wrong move costs rating, then hint and solution", async ({ page }) => {
  await mockPuzzles(page);
  await page.goto("./#/puzzles/rated");
  const board = page.getByTestId("board");
  await expect(board).toHaveAttribute("data-fen", /p7\/8\/8\/8\/3R1PPP/);
  const start = (await board.getAttribute("data-fen"))!;
  await sq(page, "h2").click();
  await sq(page, "h3").click();
  await expect(page.locator(".puzzle-card.wrong")).toContainText("Not that one");
  // The wrong move stays where it was played, in red, then goes back by itself.
  await expect(board).toHaveClass(/wrong-move/);
  await expect(board).toHaveAttribute("data-fen", /\/7P\/3R1PP1\//);
  await expect(board).toHaveAttribute("data-fen", start);
  await expect(board).not.toHaveClass(/wrong-move/);
  await page.getByRole("button", { name: "Hint" }).click();
  await expect(page.locator(".sq-hint")).toHaveCount(1);
  await page.getByRole("button", { name: "Show solution" }).click();
  await expect(page.locator(".puzzle-card.shown")).toContainText("Rxd8 was the move");
  await expect(page.getByTestId("rating-change")).toHaveText("Rating 1500 → 1470 (−30)");
  await expect(board).toHaveAttribute("data-fen", /^3R2k1/, { timeout: 5000 });

  // Redo starts it again, and solving it now doesn't change the rating.
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(board).toHaveAttribute("data-fen", start);
  await sq(page, "d2").click();
  await sq(page, "d8").click();
  await expect(board).toHaveAttribute("data-fen", /^3r2k1\/5ppp\/p7\/8\/8\/8\/5PPP\/3R2K1 w/);
  await sq(page, "d1").click();
  await sq(page, "d8").click();
  await expect(page.locator(".puzzle-card.solved")).toContainText("first try is what counts");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("puzzle-rating")).toHaveText("1470");
});

test("the rating in Settings can be cleared and typed", async ({ page }) => {
  await page.goto("./#/settings");
  const box = page.getByLabel("Your rating");
  await expect(box).toHaveValue("1200");
  await box.fill("");
  await expect(box).toHaveValue("");
  await box.pressSequentially("1650");
  await expect(box).toHaveValue("1650");
  // Leave and come back: it was saved.
  await page.getByRole("button", { name: "Home" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByLabel("Your rating")).toHaveValue("1650");
});

test("rush ends at three wrong, and offline download saves every file", async ({ page }) => {
  await mockPuzzles(page);
  await page.goto("./#/puzzles/rush/3");
  await expect(page.getByTestId("rush-clock")).toHaveText(/^[23]:\d\d$/);
  for (let i = 0; i < 3; i++) {
    const board = page.getByTestId("board");
    await expect(page.locator(".puzzle-card")).toContainText(/to move/);
    await expect(board).not.toHaveAttribute("data-fen", BACK_RANK[1] as string);
    await expect(board).not.toHaveAttribute("data-fen", BLACK_MATE[1] as string);
    // h-pawn one step: legal for whichever side is to move, and wrong in both puzzles.
    const white = (await board.getAttribute("data-fen"))!.split(" ")[1] === "w";
    await sq(page, white ? "h2" : "h7").click();
    await sq(page, white ? "h3" : "h6").click();
    if (i < 2) await expect(page.locator(".rush-strikes .bad")).toHaveCount(i + 1);
  }
  await expect(page.getByTestId("rush-over")).toContainText("Three strikes");

  await page.goto("./#/puzzles");
  await page.getByRole("button", { name: "Download 2.5 MB" }).click();
  await expect(page.getByTestId("offline-done")).toBeVisible();
});
