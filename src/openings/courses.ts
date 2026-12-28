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
      {
        name: "Italian Game: Classical Variation, Giuoco Pianissimo",
        moves: "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3",
        idea: "The same slow plan in another order: castle first, then d3 and c3. White keeps d4 in reserve, and the bishop on c4 stays aimed at f7.",
      },
      {
        name: "Italian Game: Evans Gambit",
        moves: "e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 O-O d6",
        idea: "4.b4 gives a pawn to win time. After ...Bxb4, c3 hits the bishop and prepares d4, and White castles with a lead in development. ...d6 shores up e5.",
      },
      {
        name: "Italian Game: Giuoco Piano, Greco's Attack",
        moves: "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3",
        idea: "Here White goes straight for the centre with d4. After ...exd4 cxd4 Bb4+, Nc3 blocks the check and keeps both centre pawns.",
      },
      {
        name: "Italian Game: Classical Variation, Center Holding Variation",
        moves: "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Qe7 d4 Bb6",
        idea: "Against 4...Qe7 the queen holds e5, so White plays d4 anyway. Black keeps the pawn on e5 and the bishop drops back to b6, out of reach of the pawns.",
      },
      {
        name: "Italian Game: Two Knights Defense, Fried Liver Attack",
        moves: "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7",
        idea: "If Black takes back on d5 with the knight, Nxf7 gives up the knight to drag the king out: after ...Kxf7 Qf3+ the king has to defend the d5 knight in the open.",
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
      {
        name: "Queen's Gambit Declined: Exchange Variation",
        moves: "d4 d5 c4 e6 Nc3 Nf6 e3 Be7 cxd5 exd5 Bd3 O-O Nf3 c6",
        idea: "cxd5 fixes the pawns. White develops with Bd3 and Nf3, and later often attacks Black's c6 pawn with b4 and b5, the minority attack.",
      },
      {
        name: "Queen's Gambit Declined: Tartakower Defense",
        moves: "d4 d5 c4 e6 Nc3 Be7 Nf3 Nf6 Bg5 h6 Bh4 O-O e3 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5 Rc1 Be6",
        idea: "Black asks the bishop with ...h6, then plays ...b6 to develop the light-squared bishop. After the trades, Rc1 aims down the c-file at c7, and ...Be6 keeps d5 protected.",
      },
      {
        name: "Queen's Gambit Declined: Lasker Defense, Main Line",
        moves: "d4 d5 c4 e6 Nc3 Be7 Nf3 Nf6 Bg5 h6 Bh4 O-O e3 Ne4 Bxe7 Qxe7 cxd5 Nxc3 bxc3",
        idea: "...Ne4 trades two pairs of minor pieces to free Black's cramped game. White takes back on c3 with the b-pawn, which adds a pawn to the centre.",
      },
      {
        name: "Queen's Gambit Declined: Semi-Tarrasch Defense, Exchange Variation",
        moves: "d4 Nf6 c4 e6 Nf3 d5 Nc3 c5 cxd5 Nxd5 e4 Nxc3 bxc3",
        idea: "Against ...c5, cxd5 Nxd5 e4 takes the centre with gain of time. After ...Nxc3 bxc3 White has a broad pawn centre, backed by the bishops.",
      },
      {
        name: "Slav Defense: Modern Line",
        moves: "d4 d5 c4 c6 Nf3 Nf6 g3 Bg4 Bg2 e6 O-O",
        idea: "White can also fianchetto against the Slav: the bishop on g2 presses on d5 along the long diagonal, and the king castles behind it.",
      },
      {
        name: "Queen's Gambit Declined: Harrwitz Attack, Main Line",
        moves: "d4 Nf6 c4 e6 Nf3 d5 Nc3 Be7 Bf4 O-O e3 c5 dxc5 Bxc5",
        idea: "Bf4 is the modern alternative to Bg5. When Black hits d4 with ...c5, dxc5 Bxc5 brings the bishop to c5, where White can chase it later with a3 and b4.",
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
      {
        name: "London System, with Bd3",
        moves: "d4 Nf6 Nf3 g6 Bf4 Bg7 e3 d6 Bd3",
        idea: "Bd3 is the other home for the light-squared bishop: more active than e2, it points at the kingside, and White castles next.",
      },
      {
        name: "Indian Defense: London System",
        moves: "d4 Nf6 Nf3 e6 Bf4",
        idea: "Against ...e6 the plan doesn't change: the bishop goes to f4 before e3, then c3, Bd3 and Nbd2.",
      },
      {
        name: "Queen's Pawn Game: Accelerated London System, Steinitz Countergambit Accepted",
        moves: "d4 d5 Bf4 c5 dxc5",
        idea: "Bf4 on move two gets the bishop out before anything can block it. Against ...c5 White simply takes: Black spends time winning the pawn back while White develops.",
      },
      {
        name: "Queen's Pawn Game: London System, Pterodactyl Variation",
        moves: "d4 g6 Nf3 Bg7 Bf4 c5 c3 cxd4 cxd4 Qa5+",
        idea: "Against ...g6 and ...c5, c3 holds the centre. After the trade on d4, block the check on a5 with a developing move: Nc3, Nbd2 or Qd2.",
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
      {
        name: "Caro-Kann Defense: Panov Attack",
        moves: "e4 c6 d4 d5 exd5 cxd5 c4 Nc6 Nc3 Nf6 Nf3 e6 cxd5 exd5 Bb5 Bd6 Bg5 O-O O-O",
        idea: "With c4 White fights for d5 at once. Black develops the knights to c6 and f6 and supports d5 with ...e6; after the trades on d5 both d-pawns are isolated. ...Bd6 and castling finish Black's development.",
      },
      {
        name: "Caro-Kann Defense: Karpov Variation, Modern Main Line",
        moves: "e4 c6 d4 d5 Nd2 dxe4 Nxe4 Nd7 Ng5 Ngf6 Bd3 e6 N1f3 Bd6 Qe2 h6 Ne4 Nxe4 Qxe4",
        idea: "...Nd7 prepares ...Ngf6, so Black can take back on f6 with a knight and keep the pawns healthy. Against Ng5 Black develops with ...Ngf6, ...e6 and ...Bd6 before chasing the knight with ...h6: played too early, ...h6 can allow a knight sacrifice on e6.",
      },
      {
        name: "Caro-Kann Defense: Two Knights Attack, Mindeno Variation, Retreat Line",
        moves: "e4 c6 Nc3 d5 Nf3 Bg4 h3 Bh5",
        idea: "Against the Two Knights the bishop pins the knight on f3. After h3, ...Bh5 keeps the pin; giving the bishop for the knight with ...Bxf3 is the other choice.",
      },
      {
        name: "Caro-Kann Defense: Advance Variation, Botvinnik-Carls Defense",
        moves: "e4 c6 d4 d5 e5 c5",
        idea: "Against 3.e5 Black can hit the centre at once with ...c5. It spends a second move on the c-pawn, but attacks d4 before White can support it with c3.",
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
      {
        name: "Sicilian Defense: Dragon Variation, Classical Variation",
        moves: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 Be2 Nc6",
        idea: "In the Dragon the bishop goes to g7, aiming down the long diagonal at d4 and the queenside. Against the calm Be2 setup Black develops with ...Nc6 and castles.",
      },
      {
        name: "Sicilian Defense: Najdorf Variation",
        moves: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7",
        idea: "6.Bg5 is one of White's sharpest tries. ...e6 covers d5 and makes room for the bishop; after f4, ...Be7 breaks the pin on the f6 knight.",
      },
      {
        name: "Sicilian Defense: Moscow Variation, Main Line",
        moves: "e4 c5 Nf3 d6 Bb5+ Bd7",
        idea: "3.Bb5+ avoids the open Sicilian. Block with ...Bd7: if the bishops are traded, Black takes back with the queen or knight and develops comfortably.",
      },
      {
        name: "Sicilian Defense: Smith-Morra Gambit Accepted, Chicago Defense",
        moves: "e4 c5 d4 cxd4 c3 dxc3 Nxc3 d6 Nf3 e6 Bc4 Nf6 O-O a6",
        idea: "Taking the gambit pawn is fine if Black develops carefully: ...d6 and ...e6 keep White's pieces out of d5 and blunt the bishop on c4, then ...Nf6 and ...a6 before castling.",
      },
      {
        name: "Sicilian Defense: Grand Prix Attack, Schofman Variation",
        moves: "e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bc4 e6 f5",
        idea: "In the Grand Prix White plays f4 and aims at Black's kingside. Black fianchettoes and plays ...e6 to shut out the bishop on c4.",
      },
      {
        name: "Sicilian Defense: Classical Variation, Sozin Attack",
        moves: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bc4",
        idea: "In the Classical, ...Nc6 develops and presses on d4. Against Bc4 (the Sozin) Black usually blunts the bishop with ...e6, or hits the d4 knight with ...Qb6.",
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
      {
        name: "French Defense: Exchange Variation",
        moves: "e4 e6 d4 d5 exd5 exd5 Nf3",
        idea: "After the exchange the pawns are symmetrical and Black's light-squared bishop is free. Black develops naturally: ...Nf6, ...Bd6, castles, and the bishop can go to g4.",
      },
      {
        name: "French Defense: Rubinstein Variation, Capablanca Line",
        moves: "e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3 Ngf6 Nxf6+ Nxf6 Ne5",
        idea: "...dxe4 gives up the centre for a solid game. ...Nd7 prepares ...Ngf6, so Black takes back on f6 with a knight. Black finishes with ...Bd6 or ...c5 and castles.",
      },
      {
        name: "French Defense: Classical Variation, Steinitz Variation",
        moves: "e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4",
        idea: "Against 4.Bg5 Black breaks the pin with ...Be7. After e5 the knight goes to d7, the bishops come off, and f4 supports e5; Black hits the chain with ...c5.",
      },
      {
        name: "French Defense: Tarrasch Variation, Open System, Main Line",
        moves: "e4 e6 d4 d5 Nd2 c5 exd5 exd5 Ngf3 Nc6 Bb5 Bd6 dxc5 Bxc5 O-O Ne7 c3",
        idea: "Against 3.Nd2, ...c5 opens the centre. Black ends up with an isolated pawn on d5 but free development; the knight goes to e7, so a pin on the e-file is never a problem.",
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
      {
        name: "King's Indian Defense: Averbakh Variation, Main Line",
        moves: "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5 d5 e6",
        idea: "Against Be2 and Bg5, Black hits the centre with ...c5. After d5, ...e6 opens the e-file and gives the bishop on g7 more scope.",
      },
      {
        name: "King's Indian Defense: Four Pawns Attack, Normal Attack",
        moves: "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 Be2",
        idea: "White's four centre pawns look scary, so Black strikes at once with ...c5, and after d5, ...e6 to open lines while White is still developing.",
      },
      {
        name: "King's Indian Defense: Petrosian Variation, Normal Defense",
        moves: "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 d5 Nbd7",
        idea: "When White closes the centre at once with d5, the knight goes to d7, heading for c5, where it hits e4.",
      },
      {
        name: "King's Indian Defense: Orthodox Variation, Classical System, Traditional Line",
        moves: "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 f3 f5",
        idea: "The main line. White prepares c5 and play on the queenside; Black regroups with ...Nd7 and plays ...f5 to start the race on the kingside.",
      },
      {
        name: "King's Indian Defense: Sämisch Variation, Panno Main Line",
        moves: "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 Nc6 Nge2 a6 Qd2 Rb8",
        idea: "Against the Sämisch, ...Nc6, ...a6 and ...Rb8 prepare ...b5 to open lines on the queenside, where White's king often goes.",
      },
    ],
  },
];

export const courseLineId = (course: Course, i: number) => `${course.id}:${i}`;
