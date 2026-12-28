import { expect, test, type Page } from "@playwright/test";

const sq = (page: Page, s: string) => page.locator(`[data-square="${s}"]`);
async function move(page: Page, from: string, to: string) {
  await sq(page, from).click();
  await sq(page, to).click();
}
const board = (page: Page) => page.getByTestId("board");
const play = (page: Page) => page.getByTestId("engine-play");

test("endgame lesson: read it, play against Stockfish, fail by hanging the queen, take back", async ({ page }) => {
  await page.goto("./#/endgame");
  await expect(page.getByText("0 of 7 lessons passed")).toBeVisible();
  await page.getByTestId("lesson-kq-mate").click();
  await expect(page.getByText("A queen can't checkmate on its own.")).toBeVisible();
  await page.getByTestId("start-lesson").click();
  await expect(play(page)).toContainText("Checkmate the black king.");

  // A good first move: Stockfish answers, and it's my move again.
  await move(page, "a1", "d4");
  await expect(board(page)).toHaveAttribute("data-fen", / w /, { timeout: 15_000 });
  await expect(play(page)).toHaveAttribute("data-state", "playing");

  // Take back, then hang the queen: the king takes it and the win is gone.
  await page.getByRole("button", { name: "Take back" }).click();
  await expect(board(page)).toHaveAttribute("data-fen", /^8\/8\/3k4\/8\/8\/8\/8\/Q3K3 w/);
  await move(page, "a1", "e5");
  await expect(play(page)).toHaveAttribute("data-state", "failed", { timeout: 15_000 });
  await expect(play(page)).toContainText("The win has slipped away.");
  // After a failure I can also carry on to the next position.
  await expect(page.getByRole("button", { name: "Skip" })).toBeVisible();
  await page.getByRole("button", { name: "Take back" }).click();
  await expect(play(page)).toHaveAttribute("data-state", "playing");
  await expect(board(page)).toHaveAttribute("data-fen", /^8\/8\/3k4\/8\/8\/8\/8\/Q3K3 w/);
});

test("a lesson with two positions shows both, and the second plays from Black's side", async ({ page }) => {
  await page.goto("./#/endgame/lesson/kp-vs-k/1");
  await expect(play(page)).toContainText("Same position, Black to move.");
  const a1 = (await sq(page, "a1").boundingBox())!, a8 = (await sq(page, "a8").boundingBox())!;
  expect(a8.y).toBeGreaterThan(a1.y);
  await move(page, "e8", "e7");
  await expect(board(page)).toHaveAttribute("data-fen", / b /, { timeout: 15_000 });
  await expect(play(page)).toHaveAttribute("data-state", "playing");
  // Back to the first position: straight onto its board, not the lesson text.
  await page.getByRole("button", { name: "Position 1" }).click();
  await expect(play(page)).toContainText("White to move. Reach a key square");
});

test("middlegame: a lesson, then play it out against a chosen level", async ({ page }) => {
  await page.goto("./#/middlegame");
  await page.getByTestId("lesson-outposts").click();
  await expect(page.getByText("An outpost is a square")).toBeVisible();
  await page.getByRole("button", { name: "As White" }).click();
  // The position after 10.Nd5: Black to move, so Stockfish moves first.
  await page.getByRole("radio", { name: "Beginner" }).click();
  await expect(page.getByRole("radio", { name: "Beginner" })).toHaveAttribute("aria-checked", "true");
  await expect(board(page)).toHaveAttribute("data-fen", / w /, { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Resign" })).toBeEnabled();
  await page.getByRole("button", { name: "Resign" }).click();
  await expect(play(page)).toContainText("You resigned.");
});

test("middlegame themed puzzles combine two themes", async ({ page }) => {
  await page.goto("./#/middlegame");
  await page.getByRole("button", { name: "Sacrifice" }).click();
  await expect(page.getByText("Middlegame: Sacrifice")).toBeVisible();
  await expect(page.getByTestId("puzzle")).toBeVisible({ timeout: 15_000 });
});

test("middlegame: play on from the end of an opening line", async ({ page }) => {
  await page.goto("./#/middlegame");
  await page.locator(".course-card", { hasText: "Italian Game" }).click();
  await expect(page.locator(".lesson-row")).toHaveCount(8);
  await page.locator(".lesson-row").first().click();
  // The Giuoco Pianissimo ends with 9.h3, so Stockfish moves first for Black.
  await expect(page.locator(".lesson-head")).toContainText("Giuoco Pianissimo, Main Line");
  await expect(board(page)).toHaveAttribute("data-fen", / w /, { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Resign" })).toBeEnabled();
  await page.getByRole("button", { name: "Next line →" }).click();
  await expect(page.locator(".lesson-head")).toContainText("Modern Bishop's Opening");
});
