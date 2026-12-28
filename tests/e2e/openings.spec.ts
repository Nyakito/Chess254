import { expect, test, type Page } from "@playwright/test";

const sq = (page: Page, s: string) => page.locator(`[data-square="${s}"]`);
async function move(page: Page, from: string, to: string) {
  await sq(page, from).click();
  await sq(page, to).click();
}
const board = (page: Page) => page.getByTestId("board");

const trainer = (page: Page) => page.getByTestId("line-trainer");

test("learn a line as White in stages: a slip offers Redo or Continue, a clean stage goes deeper by itself", async ({ page }) => {
  await page.goto("./#/openings");
  await page.locator(".course-card", { hasText: "Italian Game" }).click();
  await expect(page.getByText("A calm, classical answer")).toBeVisible();
  // The 4.d3 line: e4 e5 Nf3 Nc6 Bc4 Nf6 d3 h6 O-O d6, in stages of 2, 4 and 5 White moves.
  await page.locator(".course-lines li").nth(1).getByRole("button", { name: "Learn this line" }).click();
  await expect(trainer(page)).toContainText("Watch the first moves");
  await expect(trainer(page)).toContainText("Stage 1 of 3");
  await page.getByRole("button", { name: "Play it" }).click();
  await expect(trainer(page)).toContainText("Your move as White");

  // 1.d4? isn't the line: red, back, and the book move is shown.
  await move(page, "d2", "d4");
  await expect(board(page)).toHaveClass(/wrong-move/);
  await expect(trainer(page)).toContainText("the book move is e4");
  await expect(board(page)).toHaveAttribute("data-fen", /^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w/);
  await expect(board(page)).not.toHaveClass(/wrong-move/);
  await move(page, "e2", "e4");
  await expect(trainer(page)).toContainText("Your move as White");
  await move(page, "g1", "f3");
  // The stage had a slip: it waits, and I choose.
  await expect(page.getByTestId("stage-result")).toHaveText("1 slip in 2 moves. Redo the stage until it's clean, or carry on.");
  await expect(page.getByRole("button", { name: "Redo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Quiz" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(trainer(page)).toContainText("Watch the next moves");
  await expect(trainer(page)).toContainText("Stage 2 of 3");
  // Stage 2 is played from the start, clean.
  await page.getByRole("button", { name: "Play it" }).click();
  for (const [f, t] of [["e2", "e4"], ["g1", "f3"], ["f1", "c4"], ["d2", "d3"]]) {
    await expect(trainer(page)).toContainText("Your move as White");
    await move(page, f, t);
  }
  await expect(page.getByTestId("stage-result")).toContainText("All 4 moves right. Going deeper: 1 more move");
  // ...and goes deeper without a press.
  await expect(trainer(page)).toContainText("Stage 3 of 3", { timeout: 5000 });
  await page.getByRole("button", { name: "Play it" }).click();
  for (const [f, t] of [["e2", "e4"], ["g1", "f3"], ["f1", "c4"], ["d2", "d3"], ["e1", "g1"]]) {
    await expect(trainer(page)).toContainText("Your move as White");
    await move(page, f, t);
  }
  await expect(page.getByTestId("line-result")).toHaveText("All 5 moves right. It comes back in a few days.");
  await page.getByRole("button", { name: "Finish" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".course-lines li").nth(1)).toContainText(/Next|Due/);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.locator(".course-card", { hasText: "Italian Game" })).toContainText(/1 of \d+ lines learned/);
});

test("learn a line as Black: the board is flipped and White's moves play themselves", async ({ page }) => {
  await page.goto("./#/openings/learn/caro-kann/1");
  await page.getByRole("button", { name: "Play it" }).click();
  const a1 = (await sq(page, "a1").boundingBox())!, a8 = (await sq(page, "a8").boundingBox())!;
  expect(a8.y).toBeGreaterThan(a1.y);
  await expect(trainer(page)).toContainText("Your move as Black");
  await move(page, "c7", "c6");
  await expect(trainer(page)).toContainText("Your move as Black");
  await move(page, "d7", "d5");
  await expect(trainer(page)).toContainText("Stage 2 of 2", { timeout: 5000 });
  await page.getByRole("button", { name: "Play it" }).click();
  for (const [f, t] of [["c7", "c6"], ["d7", "d5"], ["c8", "f5"]]) {
    await expect(trainer(page)).toContainText("Your move as Black");
    await move(page, f, t);
  }
  await expect(page.getByTestId("line-result")).toHaveText("All 3 moves right. It comes back in a few days.");
  // A learned line counts for the daily streak.
  await page.goto("./#/progress");
  await expect(page.getByTestId("streak")).toContainText("1 day");
});

test("quiz on a line: positions in random order, find my move", async ({ page }) => {
  await page.goto("./#/openings/learn/caro-kann/1");
  await page.getByRole("button", { name: "Play it" }).click();
  await expect(trainer(page)).toContainText("Your move as Black");
  await move(page, "c7", "c6");
  await expect(board(page)).toHaveAttribute("data-fen", /3P/); // White's d4 played itself
  await expect(trainer(page)).toContainText("Your move as Black");
  await move(page, "d7", "d6"); // wrong: ...d5
  await expect(trainer(page)).toContainText("the book move is d5");
  await expect(board(page)).not.toHaveClass(/wrong-move/);
  await move(page, "d7", "d5");
  await page.getByRole("button", { name: "Quiz" }).click();
  const quiz = page.getByTestId("line-quiz");
  const answers: Record<string, [string, string]> = { "Move 1": ["c7", "c6"], "Move 2": ["d7", "d5"] };
  for (let i = 0; i < 2; i++) {
    await expect(quiz).toContainText(`question ${i + 1} of 2`);
    const text = (await quiz.textContent())!;
    const [f, t] = text.includes("Move 1:") ? answers["Move 1"] : answers["Move 2"];
    await move(page, f, t);
  }
  await expect(page.getByTestId("quiz-done")).toContainText("2 of 2 right first time");
  await page.getByRole("button", { name: "Back to the line" }).click();
  await expect(page.getByTestId("stage-result")).toBeVisible();
});

test("browse and search, step through a line, and learn it", async ({ page }) => {
  await page.goto("./#/openings/browse");
  await page.getByLabel("Search openings").fill("najdorf");
  await page.locator(".family", { hasText: "Sicilian Defense" }).waitFor();
  await page.locator(".line-item").first().click();
  await expect(page.locator(".line-name")).toContainText("Najdorf");
  const end = await board(page).getAttribute("data-fen");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(board(page)).toHaveAttribute("data-fen", /^rnbqkbnr\/pppppppp/);
  await page.getByRole("button", { name: "Forward" }).click();
  await expect(board(page)).toHaveAttribute("data-fen", /4P3/);
  await page.getByRole("button", { name: "End" }).click();
  await expect(board(page)).toHaveAttribute("data-fen", end!);
  await page.getByRole("button", { name: "Learn as Black" }).click();
  await expect(page.getByTestId("line-trainer")).toContainText("Najdorf");
});

test("my openings: score by colour, who leaves book, and my usual deviation", async ({ page }) => {
  const d = new Date();
  const month = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const g = (id: number, pgn: string, mine: "white" | "black", myResult: string, oppResult: string) => ({
    url: `https://www.chess.com/game/live/${id}`, uuid: `uuid-${id}`, pgn,
    end_time: Math.floor(Date.now() / 1000) - id * 60, time_control: "180", time_class: "blitz", rules: "chess", rated: true,
    white: { username: mine === "white" ? "Test_Player" : `Rival${id}`, rating: 1200, result: mine === "white" ? myResult : oppResult },
    black: { username: mine === "black" ? "Test_Player" : `Rival${id}`, rating: 1200, result: mine === "black" ? myResult : oppResult },
  });
  await page.route("https://api.chess.com/**", (route) => {
    const url = route.request().url();
    if (url.endsWith("/player/test_player")) return route.fulfill({ json: { username: "test_player" } });
    if (url.endsWith("/games/archives")) return route.fulfill({ json: { archives: [`https://api.chess.com/pub/player/test_player/games/${month}`] } });
    if (url.endsWith(`/games/${month}`)) return route.fulfill({ json: { games: [
      g(1, '[White "Test_Player"]\n[Black "Rival1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Kf1 Nf6 1-0', "white", "win", "resigned"),
      g(2, '[White "Test_Player"]\n[Black "Rival2"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Kf1 d6 0-1', "white", "resigned", "win"),
      g(3, '[White "Rival3"]\n[Black "Test_Player"]\n\n1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Kd2 e5 0-1', "black", "win", "resigned"),
    ] } });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto("./#/connect");
  await page.getByLabel("chess.com username").fill("Test_Player");
  await page.getByRole("button", { name: "Find my profile" }).click();
  await page.getByRole("button", { name: "Yes, that's me" }).click();
  await expect(page.locator(".game-row")).toHaveCount(3);

  await page.goto("./#/openings/mine");
  const italian = page.getByTestId("my-opening").filter({ hasText: "Italian Game" });
  await expect(italian).toContainText("2 games: 1 won, 0 drawn, 1 lost");
  await expect(italian.getByTestId("book-exit")).toHaveText("You leave book first in 2 of 2 games, around move 4.");
  await expect(italian.getByTestId("deviation")).toContainText("You usually play 4.Kf1 here (2 games); book moves are");
  await expect(italian.getByTestId("deviation")).toContainText("c3");
  await expect(italian).toContainText("Learn the Italian Game");
  await page.getByRole("tab", { name: /As Black/ }).click();
  const sicilian = page.getByTestId("my-opening").filter({ hasText: "Sicilian Defense" });
  await expect(sicilian.getByTestId("book-exit")).toHaveText("Your opponents leave book first in 1 of 1 games, around move 6.");
  await sicilian.getByRole("button", { name: "Learn the Sicilian Defense →" }).click();
  await expect(page.locator(".screen-title")).toHaveText("Sicilian Defense");
  // Any opening can be learned from here, starting with the lines I play.
  await page.goBack();
  await page.getByRole("tab", { name: /As White/ }).click();
  await page.getByTestId("my-opening").filter({ hasText: "Italian Game" }).getByRole("button", { name: "Learn the book moves here" }).click();
  await expect(page.locator(".run-head")).toContainText("Italian Game as White · 1 of 30");
  await expect(trainer(page)).toContainText("Italian Game");
  await page.getByRole("button", { name: "Play it" }).click();
  await expect(trainer(page)).toContainText("Your move as White");
});

test("at the end of a line, go deeper into the book's main continuation", async ({ page }) => {
  const lines = (await (await page.request.get("data/opening-lines.json")).json()) as [string, string, string][];
  const n = lines.findIndex((l) => l[1] === "Italian Game"); // 1.e4 e5 2.Nf3 Nc6 3.Bc4
  await page.goto(`./#/openings/train/${n}/w`);
  await page.getByRole("button", { name: "Play it" }).click();
  for (const [f, t] of [["e2", "e4"], ["g1", "f3"]]) {
    await expect(trainer(page)).toContainText("Your move as White");
    await move(page, f, t);
  }
  await expect(trainer(page)).toContainText("Stage 2 of 2", { timeout: 5000 });
  await page.getByRole("button", { name: "Play it" }).click();
  for (const [f, t] of [["e2", "e4"], ["g1", "f3"], ["f1", "c4"]]) {
    await expect(trainer(page)).toContainText("Your move as White");
    await move(page, f, t);
  }
  await expect(page.getByTestId("line-result")).toHaveText("All 3 moves right. It comes back in a few days.");
  await expect(page.getByTestId("deeper")).toContainText("Go deeper: the book goes on");
  // The next button leads on to more lines of the same opening.
  await expect(page.getByRole("button", { name: "More Italian Game lines" })).toBeVisible();
  await page.getByRole("button", { name: "Go deeper" }).click();
  await expect(trainer(page)).toContainText("Watch the next moves");
  await expect(page.locator(".line-trainer .line-name")).not.toHaveText("Italian Game");
  await page.getByRole("button", { name: "Play it" }).click();
  await expect(trainer(page)).toContainText("Your move as White");
});

test("a line I already know: Redo doesn't wipe a slip from its grade", async ({ page }) => {
  await page.goto("./#/openings/learn/caro-kann/1");
  await page.getByRole("button", { name: "Play it" }).click();
  for (const [f, t] of [["c7", "c6"], ["d7", "d5"]]) {
    await expect(trainer(page)).toContainText("Your move as Black");
    await move(page, f, t);
  }
  await expect(trainer(page)).toContainText("Stage 2 of 2", { timeout: 5000 });
  await page.getByRole("button", { name: "Play it" }).click();
  for (const [f, t] of [["c7", "c6"], ["d7", "d5"], ["c8", "f5"]]) {
    await expect(trainer(page)).toContainText("Your move as Black");
    await move(page, f, t);
  }
  await expect(page.getByTestId("line-result")).toContainText("All 3 moves right");
  // Now it's a known line: one run, no stages.
  await page.goto("./#/openings");
  await page.goto("./#/openings/learn/caro-kann/1");
  await expect(trainer(page)).toContainText("Your move as Black");
  await expect(trainer(page)).not.toContainText("Stage");
  await move(page, "c7", "c5"); // wrong
  await expect(trainer(page)).toContainText("the book move is c6");
  await page.getByRole("button", { name: "Redo" }).click();
  for (const [f, t] of [["c7", "c6"], ["d7", "d5"], ["c8", "f5"]]) {
    await expect(trainer(page)).toContainText("Your move as Black");
    await move(page, f, t);
  }
  await expect(page.getByTestId("line-result")).toHaveText("Done, with 1 slip. It comes back soon.");
});
