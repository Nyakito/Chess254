import { expect, test, type Page } from "@playwright/test";
import { Chess } from "chess.js";

const ME = "Test_Player"; // made-up accounts throughout; chess.com is mocked

/** PGN with a clock after every move: quick moves, one long think, then little time left. */
function withClocks(moves: string, head: string): { pgn: string; plies: number } {
  const c = new Chess();
  c.loadPgn(moves);
  const sans = c.history();
  const left = [180, 180];
  const body = sans.map((san, i) => {
    const side = i % 2;
    const spent = i === 4 ? 70 : i >= sans.length - 4 ? 40 : 3;
    left[side] = Math.max(1, left[side] - spent + 2);
    const s = left[side];
    const clk = `0:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    return `${i % 2 ? `${Math.ceil((i + 1) / 2)}...` : `${i / 2 + 1}.`} ${san} {[%clk ${clk}]}`;
  });
  return { pgn: `${head}\n\n${body.join(" ")}`, plies: sans.length };
}

async function mock(page: Page, opts: { clubHidden?: boolean } = {}) {
  const clubHidden = opts.clubHidden ?? true;
  const d = new Date();
  const month = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const game = (id: number, moves: string, result: string, mine: "white" | "black", myResult: string, oppResult: string) => {
    const white = mine === "white" ? ME : `Rival${id}`, black = mine === "black" ? ME : `Rival${id}`;
    const { pgn } = withClocks(moves, `[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n[TimeControl "180+2"]\n[WhiteElo "1200"]\n[BlackElo "1250"]`);
    return {
      url: `https://www.chess.com/game/live/${id}`, uuid: `uuid-${id}`, pgn: `${pgn} ${result}`,
      end_time: Math.floor(Date.now() / 1000) - id * 60, time_control: "180+2", time_class: "blitz", rules: "chess", rated: true,
      white: { username: white, rating: 1200 + id, result: mine === "white" ? myResult : oppResult },
      black: { username: black, rating: 1250, result: mine === "black" ? myResult : oppResult },
    };
  };
  await page.route("https://api.chess.com/**", async (route) => {
    const url = route.request().url();
    if (url.endsWith("/player/test_player")) return route.fulfill({ json: { username: "test_player" } });
    if (url.endsWith("/games/archives")) return route.fulfill({ json: { archives: [`https://api.chess.com/pub/player/test_player/games/${month}`] } });
    if (url.endsWith(`/games/${month}`))
      return route.fulfill({ json: { games: [
        // Two games where I hang a piece, so there's a pattern.
        game(1, "1. e4 e5 2. Qh5 Nc6 3. Qxe5+ Nxe5 4. d4 Ng6 5. Nf3 Nf6", "0-1", "white", "resigned", "win"),
        game(2, "1. e4 e5 2. Bc4 Nf6 3. Bxf7+ Kxf7 4. Nf3 Nc6 5. d3 d5", "0-1", "white", "resigned", "win"),
      ] } });
    // chess.com refuses the club's member list today (403); the other case is a made-up list.
    if (url.endsWith("/club/chess-254")) return route.fulfill({ json: { name: "CHESS +254", members_count: 3 } });
    if (url.endsWith("/club/chess-254/members"))
      return clubHidden
        ? route.fulfill({ status: 403, json: { code: 403 } })
        : route.fulfill({ json: { weekly: [], monthly: [{ username: "Alpha_Fake" }], all_time: [{ username: "Bravo_Fake" }, { username: "Test_Player" }] } });
    const stats = /\/player\/([^/]+)\/stats$/.exec(url);
    if (stats) {
      const rapid: Record<string, number> = { alpha_fake: 1800, bravo_fake: 1400, test_player: 1500, charlie_fake: 1650 };
      return route.fulfill({ json: { chess_rapid: { last: { rating: rapid[stats[1]] ?? 1000 }, record: { win: 10, loss: 5, draw: 1 } }, chess_blitz: { last: { rating: 1201 }, record: { win: 1, loss: 1, draw: 0 } } } });
    }
    return route.fulfill({ status: 404, json: {} });
  });
}

async function connect(page: Page, opts: { clubHidden?: boolean } = {}) {
  await mock(page, opts);
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Chess +254" })).toBeVisible();
  await page.getByRole("button", { name: "Connect chess.com" }).click();
  await page.getByLabel("chess.com username").fill(ME);
  await page.getByRole("button", { name: "Find my profile" }).click();
  await page.getByRole("button", { name: "Yes, that's me" }).click();
  await expect(page.locator(".game-row")).toHaveCount(2);
}

test("review in the background, then see patterns, practise, time trouble and the week", async ({ page }) => {
  test.setTimeout(240_000);
  await connect(page);
  await page.goto("./#/patterns");
  await expect(page.getByTestId("backlog")).toContainText("From 0 of 2 games");
  await page.getByRole("button", { name: "Review all 2" }).click();
  await expect(page.getByTestId("backlog")).toHaveCount(0, { timeout: 180_000 });
  await expect(page.getByTestId("headline")).toContainText("left a piece hanging");

  // Practise: the puzzle is my opponent's winning reply. Take the free piece.
  await page.getByRole("button", { name: /Practise free pieces/ }).first().click();
  await expect(page.getByTestId("puzzle")).toBeVisible();
  // The newest game comes first: after 3.Qxe5+?? the knight takes the queen. Tap to move, with a hint first.
  await page.getByRole("button", { name: "Hint" }).click();
  await expect(page.locator(".sq-hint")).toHaveCount(1);
  const sq = (s: string) => page.locator(`[data-square="${s}"]`);
  await sq("c6").click();
  await expect(page.locator(".sq-dot, .sq-ring").first()).toBeVisible();
  // Each dot or ring sits inside its own square, as a circle (a styling bug once squashed them sideways).
  for (const el of await page.locator(".sq-dot, .sq-ring").all()) {
    const d = (await el.boundingBox())!, s2 = (await el.locator("xpath=ancestor::*[@data-square][1]").boundingBox())!;
    expect(Math.abs(d.width - d.height)).toBeLessThan(2);
    expect(d.x).toBeGreaterThanOrEqual(s2.x - 1);
    expect(d.x + d.width).toBeLessThanOrEqual(s2.x + s2.width + 1);
    expect(d.y + d.height / 2).toBeCloseTo(s2.y + s2.height / 2, 0);
  }
  await sq("e5").click();
  await expect(page.locator(".puzzle-card.solved")).toContainText("Solved");
  await page.getByRole("button", { name: "Next puzzle" }).click();
  await page.getByRole("button", { name: "Show answer" }).click();
  await expect(page.locator(".puzzle-card.shown")).toContainText("The answer");
  await page.getByRole("button", { name: "Next puzzle" }).click();

  await page.goto("./#/time");
  await expect(page.getByText("reviewed games with clocks")).toBeVisible();
  await expect(page.getByText("Your longest thinks")).toBeVisible();

  await page.goto("./#/weekly");
  await expect(page.locator(".num.loss strong")).toHaveText("2");
  await expect(page.locator(".label-tile")).toHaveCount(5);
  const download = page.waitForEvent("download", { timeout: 15_000 }).catch(() => null);
  await page.getByRole("button", { name: "Share my week" }).click();
  // Without a share sheet (desktop Chromium), the picture is downloaded.
  const file = await download;
  if (file) expect(file.suggestedFilename()).toMatch(/^chess254-week-.*\.png$/);

  // Back and Home in the top bar.
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/#\/time$/);
  await page.getByRole("button", { name: "Home" }).click();
  await expect(page.getByRole("button", { name: "Back" })).toHaveCount(0);
  await expect(page.locator(".hero-name")).toHaveText("test_player"); // as chess.com spells it
  await expect(page.locator(".pattern-teaser")).toContainText("left a piece hanging");
});

test("community says Coming soon while chess.com hides the club's members", async ({ page }) => {
  await connect(page);
  await page.goto("./#/community");
  await expect(page.getByTestId("coming-soon")).toHaveText("CommunityComing soon");
  await expect(page.getByTestId("leaderboard")).toHaveCount(0);
  await page.goto("./");
  await expect(page.locator(".tile-soon")).toHaveText("Coming soon");
});

test("community ranks the club's members once chess.com lists them", async ({ page }) => {
  await connect(page, { clubHidden: false });
  await page.goto("./#/community");
  await expect(page.locator(".leaderboard .lb-name")).toHaveText(["alpha_fake", "test_playerYou", "bravo_fake"]);
  await expect(page.locator(".you-rank")).toContainText("#2 of 3");
  await page.getByRole("radio", { name: "Blitz" }).click();
  await expect(page.locator(".leaderboard li")).toHaveCount(3);
  await page.goto("./");
  await expect(page.locator(".tile-soon")).toHaveCount(0);
});
