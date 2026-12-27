import { expect, test, type Page } from "@playwright/test";
import { OPERA_GAME } from "../../src/lib/samples";

const shareUrl = (params: Record<string, string>) => `./?${new URLSearchParams(params)}`;

async function untilOfflineReady(page: Page) {
  await page.goto("./");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
  });
}

test("the installed app is a share target", async ({ request }) => {
  const m = await (await request.get("./manifest.webmanifest")).json();
  expect(m.share_target).toEqual({ action: "/Chess254/", method: "GET", params: { title: "title", text: "text", url: "url" } });
});

test("a shared PGN opens straight into the review, and the query is cleared", async ({ page }) => {
  await page.goto(shareUrl({ title: "My game", text: OPERA_GAME }));
  await expect(page.getByRole("heading", { name: "Which side did you play?" })).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  await page.getByRole("button", { name: "Paul Morphy" }).click();
  await expect(page).toHaveURL(/#\/review\/paste/);
});

test("a chess.com link to a game that isn't synced says what to do", async ({ page }) => {
  await page.goto(shareUrl({ text: "Check out this game https://www.chess.com/game/live/123456789" }));
  await expect(page.getByRole("alert")).toContainText("isn't on this device yet");
});

test("offline: sharing, an endgame lesson against the engine, and Progress all work", async ({ page, context }) => {
  await untilOfflineReady(page);
  await context.setOffline(true);
  await page.goto(shareUrl({ text: OPERA_GAME }));
  await expect(page.getByRole("heading", { name: "Which side did you play?" })).toBeVisible();

  await page.goto("./#/endgame/lesson/kq-mate");
  await page.getByTestId("start-lesson").click();
  await page.locator('[data-square="a1"]').click();
  await page.locator('[data-square="d4"]').click();
  // Stockfish has replied: White to move again, with the queen on d4.
  await expect(page.getByTestId("board")).toHaveAttribute("data-fen", /Q.* w /, { timeout: 20_000 });
  await expect(page.getByTestId("board")).not.toHaveAttribute("data-fen", /^8\/8\/3k4/);

  await page.goto("./#/progress");
  await expect(page.getByTestId("streak")).toContainText("1 day");
  await context.setOffline(false);
});
