import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { community, fetchClubMembers } from "../../src/community/community";

const json = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });
const noSleep = async () => {};

describe("community club members", () => {
  it("treats chess.com's refusals as hidden, whether it answers 403 or 404", async () => {
    // What chess.com really sends for chess-254: HTTP 404 with a 403 code in the body.
    expect(await fetchClubMembers("chess-254", json(404, { code: 403, message: "An internal error has occurred." }), noSleep)).toBeNull();
    expect(await fetchClubMembers("chess-254", json(403, { code: 403 }), noSleep)).toBeNull();
    expect(await fetchClubMembers("chess-254", json(200, { weekly: [], monthly: [], all_time: [{ username: "A_Fake" }] }), noSleep)).toEqual(["a_fake"]);
  });
  it("shows Coming soon, not an error, when the list is refused", async () => {
    community.fetcher = async (url: string) =>
      url.endsWith("/members") ? new Response(JSON.stringify({ code: 403 }), { status: 404 }) : new Response(JSON.stringify({ name: "CHESS +254", members_count: 150 }), { status: 200 });
    community.sleep = noSleep;
    await community.refresh(true);
    expect(community.get()).toMatchObject({ hidden: true, error: null });
  });
});
