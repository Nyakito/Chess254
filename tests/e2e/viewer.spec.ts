import { expect, test } from "@playwright/test";

test("paste a game, step through it, see the evaluation", async ({ page }) => {
  await page.goto("./");
  await expect(page).toHaveTitle("Chess +254");
  await page.getByRole("button", { name: "Try a sample game" }).click();
  await expect(page.getByRole("heading", { name: /Paul Morphy vs/ })).toBeVisible();

  // Start position: the engine reports a score for the eval bar.
  const status = page.getByTestId("engine-status");
  await expect(status).toHaveText(/Depth \d+/, { timeout: 30_000 });

  await page.getByRole("button", { name: "Next move" }).click();
  await expect(page.getByTestId("board")).toHaveAttribute("data-fen", /^rnbqkbnr\/pppppppp\/8\/8\/4P3/);
  await expect(page.locator(".move.current")).toHaveText("e4");

  // Last move: checkmate is shown from the rules, not the engine.
  await page.getByRole("button", { name: "Last move" }).click();
  await expect(page.locator(".move.current")).toHaveText("Rd8#");
  await expect(status).toHaveText("Checkmate. White wins.");
  await expect(page.getByTestId("evalbar")).toHaveAttribute("aria-valuenow", "100");

  await page.getByRole("button", { name: "Flip board" }).click();
  await expect(page.locator(".evalbar.flipped")).toHaveCount(1);
});

test("keyboard arrows step through moves", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard only");
  await page.goto("./");
  await page.getByRole("button", { name: "Try a sample game" }).click();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".move.current")).toHaveText("e5");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".move.current")).toHaveText("e4");
});

test("an illegal PGN shows a clear message", async ({ page }) => {
  await page.goto("./");
  await page.getByLabel("PGN").fill("1. e4 e5 2. Ke3");
  await page.getByRole("button", { name: "Open game" }).click();
  await expect(page.getByRole("alert")).toContainText('"Ke3" isn\'t legal');
});

test("the browser can call api.chess.com directly (no proxy needed)", async ({ page }) => {
  test.skip(!!process.env.CI, "needs the real chess.com API; checked locally");
  await page.goto("./");
  const status = await page.evaluate(async () => {
    const r = await fetch("https://api.chess.com/pub/player/hikaru/games/archives", { cache: "no-cache" });
    return r.status;
  });
  expect(status).toBe(200);
});
