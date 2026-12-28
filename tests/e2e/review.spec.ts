import { expect, test, type Page } from "@playwright/test";

const ME = "Test_Player"; // made-up account; chess.com is mocked below

/** Fake chess.com API with one month holding made-up games. */
async function mockChessCom(page: Page) {
  const d = new Date();
  const month = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const game = (id: number, moves: string, result: string, mine: "white" | "black") => ({
    url: `https://www.chess.com/game/live/${id}`,
    uuid: `uuid-${id}`,
    pgn: `[White "${mine === "white" ? ME : "Opponent" + id}"]\n[Black "${mine === "black" ? ME : "Opponent" + id}"]\n[Result "${result}"]\n[WhiteElo "1200"]\n[BlackElo "1250"]\n\n${moves} ${result}`,
    end_time: Math.floor(Date.now() / 1000) - id * 3600,
    time_control: "180+2", time_class: "blitz", rules: "chess", rated: true,
    white: { username: mine === "white" ? ME : `Opponent${id}`, rating: 1200, result: result === "1-0" ? "win" : "resigned" },
    black: { username: mine === "black" ? ME : `Opponent${id}`, rating: 1250, result: result === "0-1" ? "win" : "resigned" },
  });
  await page.route("https://api.chess.com/**", async (route) => {
    const url = route.request().url();
    if (url.endsWith("/nobody_here")) return route.fulfill({ status: 404, body: "{}" });
    if (url.endsWith("/test_player")) return route.fulfill({ json: { username: "test_player", name: "Test Player", joined: 1600000000 } });
    if (url.endsWith("/games/archives")) return route.fulfill({ json: { archives: [`https://api.chess.com/pub/player/test_player/games/${month}`] } });
    if (url.endsWith(`/games/${month}`))
      return route.fulfill({ json: { games: [
        game(1, "1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3#", "0-1", "black"),
        game(2, "1. d4 d5 2. c4 e6 3. Nc3 Nf6", "1-0", "white"),
        { ...game(3, "1. e4 e5", "1-0", "white"), rules: "chess960" },
      ] } });
    return route.fulfill({ status: 404, body: "{}" });
  });
}

test("connect a username, see games, review one move by move", async ({ page }) => {
  await mockChessCom(page);
  await page.goto("./");
  await page.getByRole("button", { name: "Connect chess.com" }).click();
  await page.getByLabel("chess.com username").fill(ME);
  await page.getByRole("button", { name: "Find my profile" }).click();
  await expect(page.getByText("Is this you?")).toBeVisible();
  await page.getByRole("button", { name: "Yes, that's me" }).click();

  // Two games (the variant is skipped), newest first.
  const rows = page.locator(".game-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Opponent1");
  await expect(page.getByTestId("sync-status")).toHaveText(/Updated just now/);

  await rows.first().click();
  // The game plays out on the board while it's analysed, not behind a loading screen.
  await expect(page.getByTestId("live-analysis")).toBeVisible();
  await expect(page.getByTestId("board")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start review" })).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".acc-card .acc").first()).toHaveText(/\d+\.\d/);

  await page.getByRole("button", { name: "Start review" }).click();
  await expect(page.getByTestId("square-badge")).toBeVisible();
  await expect(page.getByTestId("explanation")).toContainText("e4");

  for (let i = 1; i < 13; i++) await page.getByRole("button", { name: "Next move" }).click();
  await expect(page.getByTestId("explanation")).toContainText("Be2");

  // Reviews are saved: reopening skips the analysis.
  await page.goto("./#/games");
  await rows.first().click();
  await expect(page.getByRole("button", { name: "Start review" })).toBeVisible({ timeout: 5_000 });
});

test("filter games by result and type, and see player names on desktop", async ({ page, isMobile }) => {
  await mockChessCom(page);
  await page.goto("./#/connect");
  await page.getByLabel("chess.com username").fill(ME);
  await page.getByRole("button", { name: "Find my profile" }).click();
  await page.getByRole("button", { name: "Yes, that's me" }).click();
  const rows = page.locator(".game-row");
  await expect(rows).toHaveCount(2);
  await page.getByRole("radio", { name: "Losses" }).click();
  await expect(page.getByText("No games match these filters.")).toBeVisible();
  await expect(page.getByTestId("game-count")).toContainText("0 of 2 games");
  await page.getByRole("radio", { name: "Wins" }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole("radio", { name: "Blitz" }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByTestId("game-count")).toHaveText("2 games");

  await rows.first().click();
  await page.getByRole("button", { name: "Start review" }).click({ timeout: 60_000 });
  const names = page.locator(".board-player .name");
  if (isMobile) await expect(names.first()).toBeHidden();
  else await expect(names).toHaveText(["Opponent1", ME]); // you played Black: board flipped, you at the bottom
});

test("show the best line, then Resume returns to the same move", async ({ page }) => {
  await page.goto("./#/paste");
  await page.getByLabel("PGN").fill('[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Nf3 Qh4 3. d3 Nc6 *');
  await page.getByRole("button", { name: "Review game" }).click();
  await page.getByRole("button", { name: "A", exact: true }).click(); // which side did you play?
  await page.getByRole("button", { name: "Start review" }).click({ timeout: 60_000 });
  // Start review opens at move 1; three steps reach 2...Qh4.
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Next move" }).click();
  await expect(page.getByTestId("explanation")).toContainText("Qh4 is a blunder");
  await page.getByRole("button", { name: "Show best line" }).click();
  await expect(page.getByTestId("line-panel")).toBeVisible();
  // The line plays itself: moves appear without pressing anything.
  await expect(page.locator(".strip-move.current")).toHaveCount(1, { timeout: 5000 });
  await expect(page.locator(".line-idea strong")).toBeVisible({ timeout: 5000 });
  await page.getByRole("button", { name: /Pause line|Replay line/ }).click();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(page.getByTestId("line-panel")).toHaveCount(0);
  await expect(page.locator(".move.current")).toContainText("Qh4");
});

test("an unknown username shows a clear message", async ({ page }) => {
  await mockChessCom(page);
  await page.goto("./#/connect");
  await page.getByLabel("chess.com username").fill("nobody_here");
  await page.getByRole("button", { name: "Find my profile" }).click();
  await expect(page.getByRole("alert")).toHaveText("No chess.com player with that username.");
});

test("an illegal PGN shows a clear message", async ({ page }) => {
  await page.goto("./#/paste");
  await page.getByLabel("PGN").fill("1. e4 e5 2. Ke3");
  await page.getByRole("button", { name: "Review game" }).click();
  await expect(page.getByRole("alert")).toContainText('"Ke3" isn\'t legal');
});

test("the browser can call api.chess.com directly (no proxy needed)", async ({ page }) => {
  test.skip(!!process.env.CI, "needs the real chess.com API; checked locally");
  await page.goto("./");
  const status = await page.evaluate(async () => (await fetch("https://api.chess.com/pub/player/hikaru/games/archives", { cache: "no-cache" })).status);
  expect(status).toBe(200);
});

test("works offline after the first load: engine and opening book included", async ({ page, context }) => {
  await page.goto("./");
  // Wait until the service worker controls the page and has cached everything.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
  });
  await context.setOffline(true);
  await page.reload();
  await page.goto("./#/paste");
  await page.getByRole("button", { name: "Try a sample game" }).click();
  await page.getByRole("button", { name: "Paul Morphy" }).click();
  await page.getByRole("button", { name: "Start review" }).click({ timeout: 90_000 });
  await expect(page.locator('.strip-move[data-label="book"]').first()).toBeVisible();
  await context.setOffline(false);
});

test("Next and Previous keep the board in view on a phone", async ({ page }) => {
  await page.goto("./#/paste");
  await page.getByRole("button", { name: "Try a sample game" }).click();
  await page.getByRole("button", { name: "Paul Morphy" }).click();
  await page.getByRole("button", { name: "Start review" }).click({ timeout: 90_000 });
  const before = await page.evaluate(() => window.scrollY);
  for (let i = 0; i < 20; i++) await page.getByRole("button", { name: "Next move" }).click();
  await page.getByRole("button", { name: "Previous move" }).click();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  // ...while the sideways move strip followed along.
  expect(await page.locator(".strip-moves").evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
});

test("a long explanation never moves the board", async ({ page }) => {
  await page.goto("./#/paste");
  await page.getByRole("button", { name: "Try a sample game" }).click();
  await page.getByRole("button", { name: "Paul Morphy" }).click();
  await page.getByRole("button", { name: "Start review" }).click({ timeout: 90_000 });
  const board = page.getByTestId("board");
  const tops = new Set<number>();
  const next = page.getByRole("button", { name: "Next move" });
  let bestLine = false;
  while (await next.isEnabled()) {
    tops.add(Math.round((await board.boundingBox())!.y));
    // Once, open a best line: its card must be the same height too.
    if (!bestLine && await page.getByRole("button", { name: "Show best line" }).isEnabled()) {
      bestLine = true;
      await page.getByRole("button", { name: "Show best line" }).click();
      tops.add(Math.round((await board.boundingBox())!.y));
      await page.getByRole("button", { name: "Resume", exact: true }).click();
    }
    await next.click();
  }
  tops.add(Math.round((await board.boundingBox())!.y));
  expect(bestLine).toBe(true);
  expect([...tops]).toHaveLength(1);
});

test("try a move the game didn't play, and Stockfish answers it", async ({ page }) => {
  await page.goto("./#/paste");
  await page.getByLabel("PGN").fill('[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Nf3 Qh4 3. d3 Nc6 *');
  await page.getByRole("button", { name: "Review game" }).click();
  await page.getByRole("button", { name: "A", exact: true }).click();
  await page.getByRole("button", { name: "Start review" }).click({ timeout: 60_000 });
  // At move 1 (after 1.e4) Black played ...e5. Try ...d5 instead.
  const board = page.getByTestId("board");
  await board.locator('[data-square="d7"]').click();
  await board.locator('[data-square="d5"]').click();
  await expect(page.getByTestId("line-panel")).toContainText("Your try");
  // Stockfish replies for White, so it's Black to move again.
  await expect(board).toHaveAttribute("data-fen", / b /, { timeout: 8000 });
  await expect(page.locator(".try-note")).toContainText("d5");
  await expect(page.locator(".strip-move")).toHaveCount(2);
  // Playing the game's own move just steps on.
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await board.locator('[data-square="e7"]').click();
  await board.locator('[data-square="e5"]').click();
  await expect(page.getByTestId("line-panel")).toHaveCount(0);
  await expect(page.locator(".move.current")).toContainText("e5");
});

test("Retry a blunder: the game's move is refused, a good move is found", async ({ page }) => {
  await page.goto("./#/paste");
  await page.getByLabel("PGN").fill('[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Nf3 Qh4 3. d3 Nc6 *');
  await page.getByRole("button", { name: "Review game" }).click();
  await page.getByRole("button", { name: "B", exact: true }).click();
  await page.getByRole("button", { name: "Start review" }).click({ timeout: 60_000 });
  const retry = page.getByRole("button", { name: "Retry this move" });
  await expect(retry).toBeDisabled(); // 1.e4 is fine
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Next move" }).click();
  await expect(page.getByTestId("explanation")).toContainText("Qh4 is a blunder");
  await retry.click();
  const panel = page.getByTestId("retry-panel");
  await expect(panel).toContainText("find a better move than Qh4");
  const board = page.getByTestId("board");
  await expect(board).toHaveAttribute("data-fen", /^rnbqkbnr\/pppp1ppp\/8\/4p3\/4P3\/5N2/);
  // The game's own move again is refused.
  await board.locator('[data-square="d8"]').click();
  await board.locator('[data-square="h4"]').click();
  await expect(panel).toContainText("is the move from the game");
  await expect(board).not.toHaveClass(/wrong-move/);
  // ...Nc6 defends e5: a good move.
  await board.locator('[data-square="b8"]').click();
  await board.locator('[data-square="c6"]').click();
  await expect(panel.locator(".retry-found")).toContainText("Nc6", { timeout: 8000 });
  await page.getByRole("button", { name: "Back to the game" }).click();
  await expect(page.getByTestId("explanation")).toContainText("Qh4 is a blunder");
});
