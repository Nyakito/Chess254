/**
 * The starter set: a few main lines for each opening, with the idea behind them.
 * The text is our own. Every line is checked by a test: every position is in the Lichess
 * openings book, the last named position has exactly the name given here, and Stockfish
 * agrees that none of the learner's moves is an inaccuracy or worse.
 */
export interface CourseLine {
  /** Exact Lichess name of the deepest named position the line reaches. */
  name: string;
  /** SAN moves from the start, space separated, without move numbers. */
  moves: string;
  idea: string;
}

export interface Course {
  id: string;
  title: string;
  side: "w" | "b";
  /** Which Lichess opening names belong to this course, to link My openings to it. */
  match: RegExp;
  intro: string;
  lines: CourseLine[];
}

export const COURSES: Course[] = [
  {
    id: "italian", title: "Italian Game", side: "w", match: /^Italian Game/,
    intro: "White develops quickly, aims the bishop on c4 at f7, Black's weakest point, and castles early. A calm, classical answer to 1...e5.",
    lines: [
      {
        name: "Italian Game: Classical Variation, Giuoco Pianissimo, Main Line",
        moves: "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7 h3",
        idea: "A slow build-up. c3 prepares d4 one day, d3 keeps e4 protected and Re1 adds to it. Bb3 steps back before ...b5 can hit the bishop, and h3 takes g4 away from Black's bishop and knight.",
      },
      {
        name: "Italian Game: Two Knights Defense, Modern Bishop's Opening",
        moves: "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 h6 O-O d6",
        idea: "3...Nf6 attacks the e4 pawn. 4.d3 simply protects it, then White castles and builds up as in the main line.",
      },
      {
        name: "Italian Game: Two Knights Defense",
        moves: "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2",
        idea: "4.Ng5 hits f7 with knight and bishop together. After 4...d5 5.exd5 Na5 White checks on b5 and comes out a pawn up; Black gets quick development for it.",
      },
    ],
  },
  {
    id: "queens-gambit", title: "Queen's Gambit", side: "w", match: /^(Queen's Gambit (Declined|Accepted)|Slav Defense)/,
    intro: "White offers the c-pawn to pull Black's d-pawn away from the centre. If Black takes, White usually wins the pawn back with ease.",
    lines: [
      {
        name: "Queen's Gambit Declined: Orthodox Defense",
        moves: "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7",
        idea: "Black holds d5 with ...e6. White develops naturally, and Bg5 pins the knight on f6, one of d5's defenders.",
      },
      {
        name: "Queen's Gambit Accepted: Classical Defense, Normal Line",
        moves: "d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O",
        idea: "After 2...dxc4 White doesn't hurry: Nf3 and e3, then Bxc4 takes the pawn back with a developed bishop.",
      },
      {
        name: "Slav Defense: Czech Variation",
        moves: "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5",
        idea: "In the Slav, Black supports d5 with ...c6 and keeps the light-squared bishop free. After ...dxc4, a4 stops ...b5 from holding on to the pawn.",
      },
    ],
  },
  {
    id: "london", title: "London System", side: "w", match: /London System/,
    intro: "White sets up the same way against almost anything: d4, Nf3, Bf4, e3, c3 and Nbd2. Easy to learn and very solid.",
    lines: [
      {
        name: "Queen's Pawn Game: London System",
        moves: "d4 d5 Nf3 Nf6 Bf4 c5 e3 Nc6 Nbd2 e6 c3",
        idea: "Pawns on c3, d4 and e3 hold the centre, and the bishop went to f4 before e3, so it isn't shut in behind its own pawns.",
      },
      {
        name: "London System, with Be2",
        moves: "d4 Nf6 Nf3 g6 Bf4 Bg7 e3 d6 Be2 O-O",
        idea: "Against a King's Indian setup the plan is the same: Bf4 and e3, then Be2 and castle. The bishop on f4 eyes the d6 pawn.",
      },
      {
        name: "London System: Poisoned Pawn Variation",
        moves: "d4 Nf6 Nf3 d5 Bf4 c5 e3 Qb6 Nc3",
        idea: "...Qb6 attacks b2. Instead of defending it, 5.Nc3 offers it: after ...Qxb2, Nb5 threatens Nc7+, forking the king and the rook.",
      },
    ],
  },
  {
    id: "caro-kann", title: "Caro-Kann Defense", side: "b", match: /^Caro-Kann Defense/,
    intro: "Black supports ...d5 with ...c6 first, so the light-squared bishop can come out before ...e6. Solid, with a healthy pawn structure.",
    lines: [
      {
        name: "Caro-Kann Defense: Classical Variation, Spassky Variation",
        moves: "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3",
        idea: "After 3...dxe4 4.Nxe4 the bishop comes to f5, the knight on g3 chases it, and when h4–h5 pushes it back to h7 Black trades it with ...Bxd3.",
      },
      {
        name: "Caro-Kann Defense: Advance Variation, Short Variation",
        moves: "e4 c6 d4 d5 e5 Bf5 Nf3",
        idea: "Against 3.e5 the bishop goes to f5 first, while the way is still open. ...e6 comes next, and ...c5 later hits White's centre.",
      },
      {
        name: "Caro-Kann Defense: Exchange Variation, Rubinstein Variation",
        moves: "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4",
        idea: "After the exchange the pawns are symmetrical. Black develops the knights to c6 and f6, and the bishop often goes to g4.",
      },
    ],
  },
  {
    id: "sicilian", title: "Sicilian Defense", side: "b", match: /^Sicilian Defense/,
    intro: "Black answers 1.e4 with ...c5, fighting for d4 from the side. The game is unbalanced from the start, which gives Black real winning chances.",
    lines: [
      {
        name: "Sicilian Defense: Najdorf Variation, English Attack",
        moves: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6",
        idea: "...a6 keeps White's pieces off b5. After 6.Be3, ...e5 kicks the knight from d4 and takes space, and ...Be6 develops with an eye on the queenside.",
      },
      {
        name: "Sicilian Defense: Alapin Variation, Barmen Defense",
        moves: "e4 c5 c3 d5 exd5 Qxd5 d4 Nc6 Nf3",
        idea: "2.c3 prepares d4, so Black hits the centre at once with ...d5. The queen can take back on d5 because the c3 pawn keeps White's knight off c3.",
      },
      {
        name: "Sicilian Defense: Closed",
        moves: "e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6",
        idea: "Against the Closed Sicilian Black mirrors White: ...g6 and ...Bg7 put the bishop on the long diagonal, and ...d6 covers e5.",
      },
    ],
  },
  {
    id: "french", title: "French Defense", side: "b", match: /^French Defense/,
    intro: "With ...e6 and ...d5 Black builds a solid wall and challenges White's centre. The light-squared bishop can get stuck, so Black hits back with ...c5.",
    lines: [
      {
        name: "French Defense: Advance Variation, Paulsen Attack",
        moves: "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6",
        idea: "Against 3.e5 Black attacks the base of White's chain with ...c5. The knight on c6 and the c5 pawn pile up on d4, and the queen on b6 attacks b2.",
      },
      {
        name: "French Defense: Winawer Variation, Advance Variation",
        moves: "e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7",
        idea: "3...Bb4 pins the knight on c3. After 4.e5 c5 5.a3 Black gives the bishop for the knight, which doubles White's c-pawns.",
      },
      {
        name: "French Defense: Tarrasch Variation, Closed Variation",
        moves: "e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6",
        idea: "Against 3.Nd2 Black plays ...Nf6. When 4.e5 drives it to d7, ...c5 and ...Nc6 attack d4.",
      },
    ],
  },
  {
    id: "kings-indian", title: "King's Indian Defense", side: "b", match: /^King's Indian Defense/,
    intro: "Black lets White take the centre, castles behind the bishop on g7, then strikes back with ...e5. Sharp, with chances to attack.",
    lines: [
      {
        name: "King's Indian Defense: Orthodox Variation, Aronin-Taimanov Defense",
        moves: "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7",
        idea: "After ...e5 and ...Nc6 White closes the centre with d5. The knight goes to e7, out of the way of the f-pawn, ready for ...f5 and a kingside attack.",
      },
      {
        name: "King's Indian Defense: Sämisch Variation",
        moves: "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 Nge2 c6",
        idea: "With f3 and Be3 White builds a big centre. Black castles, then challenges it with ...e5, and ...c6 gets ready for ...d5 or ...b5.",
      },
      {
        name: "King's Indian Defense: Fianchetto Variation, Classical Fianchetto",
        moves: "d4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5",
        idea: "When White fianchettoes too, Black plays ...Nbd7 to support ...e5 and fight for the centre.",
      },
    ],
  },
];

export const courseLineId = (course: Course, i: number) => `${course.id}:${i}`;
