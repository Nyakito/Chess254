import { describe, expect, it } from "vitest";
import { PgnError, gameTitle, parseGame, splitPgn } from "../../src/lib/pgn";
import { OPERA_GAME, SPECIAL_MOVES, STALEMATE } from "../fixtures/games";

describe("PGN", () => {
  it("parses a full game ending in checkmate", () => {
    const g = parseGame(OPERA_GAME);
    expect(g.plies).toHaveLength(33);
    expect(g.plies.at(-1)!.san).toBe("Rd8#");
    expect(g.ending).toBe("checkmate");
    expect(gameTitle(g.headers)).toBe("Paul Morphy vs Duke Karl / Count Isouard, 1-0");
    expect(g.plies[22]).toMatchObject({ san: "O-O-O", color: "w", flags: { castle: true } });
  });
  it("handles castling, en passant and promotion", () => {
    const g = parseGame(SPECIAL_MOVES);
    const ep = g.plies.find((p) => p.san === "exd6")!;
    expect(ep.flags).toMatchObject({ enPassant: true, capture: true });
    const promo = g.plies.find((p) => p.san.startsWith("exf8=Q"))!;
    expect(promo).toMatchObject({ uci: "e7f8q", flags: { promotion: true, capture: true } });
    expect(g.plies.filter((p) => p.flags.castle).map((p) => p.color)).toEqual(["b", "w"]);
  });
  it("starts from a FEN header and detects stalemate", () => {
    const g = parseGame(STALEMATE);
    expect(g.startFen).toBe("7k/5Q2/6K1/8/8/8/8/8 w - - 0 1");
    expect(g.ending).toBe("stalemate");
  });
  it("keeps chess.com clock comments out of the way", () => {
    const g = parseGame('[White "a"]\n[Black "b"]\n\n1. e4 {[%clk 0:02:59.9]} 1... e5 {[%clk 0:02:58]} 2. Nf3 *');
    expect(g.plies.map((p) => p.san)).toEqual(["e4", "e5", "Nf3"]);
  });
  it("splits a file with several games", () => {
    const parts = splitPgn(OPERA_GAME + "\n\n" + SPECIAL_MOVES + "\r\n");
    expect(parts).toHaveLength(2);
    expect(parseGame(parts[1]).headers.White).toBe("Test A");
  });
  it("explains an illegal move", () => {
    expect(() => parseGame("1. e4 e5 2. Ke3")).toThrow(PgnError);
    expect(() => parseGame("1. e4 e5 2. Ke3")).toThrow(/Ke3/);
  });
});

describe("shared chess.com links", () => {
  it("finds the game id in the link shapes chess.com uses", async () => {
    const { chessComGameId } = await import("../../src/lib/share");
    expect(chessComGameId("https://www.chess.com/game/live/123456789")).toBe("123456789");
    expect(chessComGameId("Look: https://www.chess.com/game/daily/555?move=3")).toBe("555");
    expect(chessComGameId("https://www.chess.com/live/game/42")).toBe("42");
    expect(chessComGameId("https://www.chess.com/analysis/game/live/77")).toBe("77");
    expect(chessComGameId("https://www.chess.com/de/game/live/88")).toBe("88");
    expect(chessComGameId("https://www.chess.com/member/someone")).toBeNull();
  });
});
