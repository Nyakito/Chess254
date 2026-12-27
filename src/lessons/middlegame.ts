import { Chess } from "chess.js";

/**
 * Short middlegame lessons. Each position is reached by real opening moves from the start, so
 * it's legal and the kind of position people get. The text is our own. A test checks that each
 * position is roughly balanced, as the text never claims more, so "Play it out" from either side
 * is a fair game.
 */
export interface MiddlegameLesson {
  id: string;
  title: string;
  short: string;
  /** Where the position comes from. */
  opening: string;
  /** SAN moves from the start, space separated. */
  moves: string;
  /** Squares the text talks about, tinted on the board. */
  marks: string[];
  /** Plans the text talks about, as arrows. */
  arrows: [string, string][];
  /** The side whose view the board takes. */
  view: "w" | "b";
  text: string[];
}

export const MIDDLEGAME_LESSONS: MiddlegameLesson[] = [
  {
    id: "weak-squares",
    title: "Weak squares",
    short: "Squares no pawn can guard any more",
    opening: "Sicilian Najdorf",
    moves: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O Be3 Be6",
    marks: ["d5"],
    arrows: [["c3", "d5"], ["f6", "d5"]],
    view: "w",
    text: [
      "A weak square is one that no pawn can ever guard again. Pawns only move forward, so every pawn move leaves squares behind that it can't cover any more.",
      "Black played ...e5 to gain space and fight for the centre. The price is d5: Black's c-pawn is gone and the e-pawn has moved past it, so only pieces can guard d5 now.",
      "White's plan is to put a piece on d5, ideally a knight, and to trade off the black pieces that guard it: the knight on f6 and the bishop on e6. Black wants to play ...d5 one day, which gets rid of the weakness for good.",
    ],
  },
  {
    id: "outposts",
    title: "Outposts",
    short: "A knight that can't be chased away",
    opening: "Sicilian Sveshnikov",
    moves: "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Bxf6 gxf6 Nd5",
    marks: ["d5"],
    arrows: [["e4", "d5"], ["f6", "f5"]],
    view: "w",
    text: [
      "An outpost is a square in your opponent's half that your pawn protects and no enemy pawn can attack. A knight on an outpost can't be chased away, and from there it reaches squares deep in the enemy camp.",
      "White's knight on d5 is protected by the e4 pawn. Black has no c-pawn and the e-pawn is on e5, so no black pawn can ever attack it.",
      "Black's only way to remove it is to trade a piece for it, which is why the light-squared bishop matters so much here. In return Black has the two bishops and can hit White's centre with ...f5.",
    ],
  },
  {
    id: "open-files",
    title: "Open files",
    short: "Where the rooks belong",
    opening: "French Exchange",
    moves: "e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Re1",
    marks: ["e2", "e3", "e4", "e5", "e6", "e7"],
    arrows: [["e1", "e7"]],
    view: "w",
    text: [
      "A file with no pawns on it is open. Rooks belong on open files: from there they reach the far end of the board, and a rook on the seventh row attacks pawns that only pieces can protect.",
      "The e-pawns have been swapped, so the e-file is open, and White has just put a rook on it. Black will answer ...Re8 to contest it. Often the rooks are traded there, and the side left in control of the file can invade.",
      "A good rule: put your rooks on files that are open, or soon will be. A rook stuck behind its own pawns isn't playing.",
    ],
  },
  {
    id: "pawn-structure",
    title: "Pawn structure",
    short: "The isolated queen's pawn",
    opening: "Caro-Kann Panov",
    moves: "e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 cxd5 Nxd5 Bd3 Nc6 O-O O-O Re1",
    marks: ["d4", "d5", "e5"],
    arrows: [["f3", "e5"]],
    view: "w",
    text: [
      "The pawns decide the plans, because they change slowly. A pawn with no friendly pawns on the files beside it is isolated. White's d4 pawn is the best-known one: the isolated queen's pawn.",
      "It has two sides. It gives White space, open lines for the pieces and the e5 square for a knight, so White should play actively and look for an attack. But no pawn can ever protect it, and the square in front of it, d5, is a safe home for a black piece.",
      "So the plans are opposite. White keeps the pieces on and attacks. Black blocks the pawn on d5, trades pieces and heads for an endgame, where the pawn is easiest to win.",
    ],
  },
  {
    id: "bad-pieces",
    title: "Bad pieces",
    short: "A bishop stuck behind its pawns",
    opening: "French Advance",
    moves: "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Be2 cxd4 cxd4 Nh6 Nc3 Nf5",
    marks: ["c8", "d5", "e6"],
    arrows: [["f5", "d4"]],
    view: "b",
    text: [
      "A piece is bad when it has little to do. The classic case is a bishop stuck behind its own pawns, fixed on the bishop's colour.",
      "Black's light-squared bishop on c8 is shut in by the pawns on d5 and e6, which stand on light squares and can't easily move. Compare the knight on f5: active, and hitting d4.",
      "There are two cures: swap the bad piece off, for example with ...b6 and ...Ba6 to trade it for White's good bishop, or change the pawns, as ...f6 does. The other side should avoid that trade.",
    ],
  },
  {
    id: "king-safety",
    title: "King safety",
    short: "Pawn storms and opposite castling",
    opening: "Sicilian Dragon, Yugoslav Attack",
    moves: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O",
    marks: ["g8", "c1"],
    arrows: [["h2", "h5"], ["a8", "c8"]],
    view: "w",
    text: [
      "Your king is safest behind pawns that haven't moved. Every pawn move in front of it leaves holes, and open files near it are roads for the enemy rooks.",
      "Here the kings have castled on opposite sides, and that changes things. White can push the h- and g-pawns at Black's king without weakening its own, with h4 and h5 to open the h-file. Black attacks on the other side, with ...Rc8 on the half-open c-file and ...Ne5 to hit the bishop on c4.",
      "It's a race: count how fast each attack arrives. With both kings on the same side, pushing the pawns in front of your own king is much riskier.",
    ],
  },
  {
    id: "trades",
    title: "When to trade",
    short: "Who does the swap help?",
    opening: "Queen's Gambit Declined, Exchange",
    moves: "d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 c6 Bd3 Nbd7 Qc2 O-O Nf3 Re8 O-O Nf8",
    marks: ["c8"],
    arrows: [["f6", "e4"], ["b2", "b4"]],
    view: "w",
    text: [
      "Every trade changes the balance, so before you swap, ask who it helps.",
      "Trade when you are ahead in material, when your position is cramped (fewer pieces need less room), or when it removes your opponent's best piece. Avoid trades when you are attacking, or when you'd be left with a bad piece against a good one.",
      "Here Black has a little less room, and the bishop on c8 is the hardest piece to bring out. That's why Black likes ...Ne4 to swap a pair of pieces. White keeps the pieces on and plans b4 and b5 against Black's queenside pawns: the minority attack.",
    ],
  },
];

/** The position a lesson shows. */
export function lessonFen(l: MiddlegameLesson): string {
  const c = new Chess();
  for (const san of l.moves.split(" ")) c.move(san);
  return c.fen();
}

/** Middlegame themed practice: the `middlegame` theme together with one more, from the puzzle data. */
export const MIDDLEGAME_THEMES = ["kingsideAttack", "queensideAttack", "sacrifice", "defensiveMove", "quietMove"];
