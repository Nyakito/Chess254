/**
 * Endgame lessons, in the order the spec gives. The text is our own. A test checks that every
 * position is legal and that Stockfish agrees with its stated result.
 */
export type Goal =
  /** Win. `until` says when the lesson is passed, as long as Stockfish still says it's won. */
  | { kind: "win"; until: "mate" | "promote" | "noPawns" }
  /** Hold the draw for `moves` of my moves, or reach a draw by the rules. */
  | { kind: "draw"; moves: number };

export interface Task {
  fen: string;
  /** The side I play. Usually the side to move; if not, the engine moves first. */
  side: "w" | "b";
  goal: Goal;
  /** The instruction above the board. */
  task: string;
  /** Hint, before I ask the engine for a move. */
  tip: string;
}

export interface Lesson {
  id: string;
  title: string;
  short: string;
  text: string[];
  tasks: Task[];
}

export const ENDGAME_LESSONS: Lesson[] = [
  {
    id: "kq-mate",
    title: "King and queen mate",
    short: "Push the king to the edge and mate it",
    text: [
      "A queen can't checkmate on its own. It needs its king's help, and the lone king first has to be driven to the edge of the board.",
      "Use the queen as a fence. Put it a knight's move away from the enemy king: that takes away a whole block of squares. Each time the king steps back, follow it with the queen, keeping that knight's-move distance, and the box gets smaller.",
      "Once the king is stuck on the edge, stop chasing it. Walk your own king over, then mate with the queen on the edge row, protected by your king.",
      "Watch out for stalemate. Before every queen move, check that the lone king will still have a legal move.",
    ],
    tasks: [{
      fen: "8/8/3k4/8/8/8/8/Q3K3 w - - 0 1", side: "w", goal: { kind: "win", until: "mate" },
      task: "Checkmate the black king.",
      tip: "Fence the king in: put your queen a knight's move from it, then bring your king.",
    }, {
      fen: "8/8/8/4k3/8/8/8/K6Q w - - 0 1", side: "w", goal: { kind: "win", until: "mate" },
      task: "Your king starts in the far corner. Checkmate the black king.",
      tip: "Box the king in with the queen first; your king has a long walk, so start it early.",
    }, {
      fen: "q3k3/8/8/8/3K4/8/8/8 b - - 0 1", side: "b", goal: { kind: "win", until: "mate" },
      task: "Now with Black. Checkmate the white king.",
      tip: "The same method from the other side: queen a knight's move away, then bring your king.",
    }],
  },
  {
    id: "kr-mate",
    title: "King and rook mate",
    short: "Box the king in, row by row",
    text: [
      "A rook can also mate with its king's help. It takes longer than with a queen, usually 15 to 20 moves from the middle of the board.",
      "The rook cuts the enemy king off along a row or a file. Bring your king towards it until the two kings face each other with one square between them. Now a check from the rook pushes the enemy king back one row.",
      "When the kings don't face each other, make a waiting move with the rook along its line, far away from the enemy king, and let the king come to you. Repeat until the king is on the edge: then the rook check is mate.",
      "If the enemy king attacks your rook, move the rook to the far side of the board, staying on the same line.",
    ],
    tasks: [{
      fen: "8/8/8/3k4/8/8/8/R3K3 w - - 0 1", side: "w", goal: { kind: "win", until: "mate" },
      task: "Checkmate the black king.",
      tip: "Cut the king off with the rook, then bring your king up to face it.",
    }, {
      fen: "8/8/8/8/4k3/8/8/4K2R w - - 0 1", side: "w", goal: { kind: "win", until: "mate" },
      task: "The black king is in the middle. Push it to an edge and mate it.",
      tip: "Rook to the fourth row cuts the king off; bring your king up before you check.",
    }, {
      fen: "r3k3/8/8/8/8/3K4/8/8 b - - 0 1", side: "b", goal: { kind: "win", until: "mate" },
      task: "Now with Black. Checkmate the white king.",
      tip: "Cut the king off along a row with the rook, and walk your king down to face it.",
    }],
  },
  {
    id: "opposition",
    title: "Opposition",
    short: "Make the other king give way",
    text: [
      "Kings can never stand next to each other. When they face each other with one square between them, the side that has to move must step aside. Having your opponent to move in that position is called having the opposition.",
      "In king and pawn endings the opposition often decides the game: the king that steps aside lets the other king through.",
      "Here the kings are three squares apart on the e-file, so nobody has the opposition yet. With White to move, Ke4 takes it: Black has to give way, and the white king walks forward in front of its pawn.",
      "With Black to move it's the other way round: Black takes the opposition with ...Ke5, and keeps it whenever the white king comes closer.",
    ],
    tasks: [
      {
        fen: "8/8/4k3/8/8/4K3/4P3/8 w - - 0 1", side: "w", goal: { kind: "win", until: "promote" },
        task: "White to move. Take the opposition and queen the pawn.",
        tip: "Move your king so the kings face each other with one square between, with Black to move.",
      },
      {
        fen: "8/8/4k3/8/8/4K3/4P3/8 b - - 0 1", side: "b", goal: { kind: "draw", moves: 12 },
        task: "Black to move. Take the opposition and hold the draw.",
        tip: "Face the white king with one square between you, and stay in front of the pawn.",
      },
      {
        fen: "8/8/8/4k3/8/4K3/4P3/8 b - - 0 1", side: "w", goal: { kind: "win", until: "promote" },
        task: "The kings already face each other, and Black must move. Keep the opposition and queen the pawn.",
        tip: "Whichever way the black king steps, step your king forward on the other side.",
      },
      {
        fen: "8/8/8/4k3/8/4K3/4P3/8 w - - 0 1", side: "b", goal: { kind: "draw", moves: 12 },
        task: "Same position, but White must move. Keep the opposition and hold the draw.",
        tip: "When the white king steps forward, face it again; when it steps aside, step back in front of the pawn.",
      },
    ],
  },
  {
    id: "kp-vs-k",
    title: "King and pawn against king",
    short: "Key squares: the king goes first",
    text: [
      "With a single pawn, the stronger side wins only if its king reaches one of the pawn's key squares. For a pawn that hasn't reached the middle of the board, they are the three squares two rows in front of it. For the e4 pawn here: d6, e6 and f6.",
      "Once your king stands on a key square, the pawn queens whatever the other side does. So the king leads and the pawn follows. Pushing the pawn too early is the usual way to throw the win away.",
      "The defender stands in front of the pawn and uses the opposition to keep the attacking king off the key squares. If the pawn is pushed all the way, the defending king should go straight back in front of it.",
      "A rook's pawn is the exception. If the defending king reaches the corner in front of it, it can never be driven out, and the game is a draw however well the other side plays.",
    ],
    tasks: [
      {
        fen: "4k3/8/8/4K3/4P3/8/8/8 w - - 0 1", side: "w", goal: { kind: "win", until: "promote" },
        task: "White to move. Reach a key square and queen the pawn.",
        tip: "Your king can step onto e6, d6 or f6 right away.",
      },
      {
        fen: "4k3/8/8/4K3/4P3/8/8/8 b - - 0 1", side: "b", goal: { kind: "draw", moves: 12 },
        task: "Same position, Black to move. Keep the king off the key squares.",
        tip: "Face the white king: ...Ke7 takes the opposition.",
      },
      {
        fen: "8/4k3/8/8/4K3/8/4P3/8 w - - 0 1", side: "w", goal: { kind: "win", until: "promote" },
        task: "Your king already stands on a key square of the e2 pawn (d4, e4 or f4). Queen the pawn.",
        tip: "Keep the king in front of the pawn and use the opposition; push the pawn only when the king has made room.",
      },
      {
        fen: "8/k7/8/8/8/1K6/P7/8 b - - 0 1", side: "b", goal: { kind: "draw", moves: 12 },
        task: "A rook's pawn. Reach the corner in front of it and hold the draw.",
        tip: "Head for a8 and stay near it; if White ever leaves you no move, check for stalemate.",
      },
    ],
  },
  {
    id: "lucena",
    title: "Lucena position",
    short: "Build a bridge with your rook",
    text: [
      "The Lucena is the best-known winning rook ending. Your pawn is on the seventh row, your king is on the square in front of it, and your rook cuts the enemy king off along a file.",
      "Your king wants to step out of the way so the pawn can queen, but then the enemy rook checks it from behind, again and again.",
      "The answer is to build a bridge. First bring your rook to the fourth row. Then step your king out and walk it towards your rook. When it can't escape the checks any more, put the rook in between: the checks stop and the pawn queens.",
    ],
    tasks: [{
      fen: "1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1", side: "w", goal: { kind: "win", until: "promote" },
      task: "White to move. Queen the pawn.",
      tip: "Rook to the fourth row first, then bring your king out.",
    }, {
      fen: "2K5/2P1k3/8/8/8/8/1r6/3R4 w - - 0 1", side: "w", goal: { kind: "win", until: "promote" },
      task: "The same idea on the c-file. Queen the pawn.",
      tip: "Rook up to the fourth row, king out towards it, then block the checks with the rook.",
    }, {
      fen: "2r5/R7/8/8/8/8/1p1K4/1k6 b - - 0 1", side: "b", goal: { kind: "win", until: "promote" },
      task: "Now you are Black: the same bridge, seen from the other side. Queen the pawn.",
      tip: "Rook to your fourth row first (...Rc5), then bring your king out.",
    }],
  },
  {
    id: "philidor",
    title: "Philidor position",
    short: "Defend a rook ending from the front",
    text: [
      "The Philidor is the defender's friend in rook endings. If your king stands on the square in front of the enemy pawn, a draw is easy.",
      "Keep your rook on your third row: here the sixth, where it is now. From there it stops the white king coming forward to support the pawn.",
      "If the pawn moves up to that row, it can no longer shelter its king from checks from behind. Now drop your rook to the far end of the board and check the king from behind until White gives up trying.",
      "Don't let your king be pushed off the pawn's path, and don't leave the third row before the pawn comes forward.",
    ],
    tasks: [{
      fen: "4k3/7R/r7/4PK2/8/8/8/8 b - - 0 1", side: "b", goal: { kind: "draw", moves: 15 },
      task: "Black to move. Hold the draw.",
      tip: "Keep the rook on the sixth row until the pawn reaches it.",
    }, {
      fen: "8/8/8/8/4pk2/R7/7r/4K3 w - - 0 1", side: "w", goal: { kind: "draw", moves: 15 },
      task: "Now you defend with White. Hold the draw.",
      tip: "Keep the rook on your third row until the pawn reaches it, then check from behind.",
    }],
  },
  {
    id: "q-vs-p",
    title: "Queen against pawn",
    short: "Stop a pawn on the seventh",
    text: [
      "A queen beats a pawn on the seventh row, even with the pawn's king beside it, as long as the pawn is on a centre or knight file. Pawns on a rook's or bishop's file are often a draw because of stalemate tricks, so those are for later.",
      "The method: check, or attack the pawn, until the defending king has to step in front of its own pawn. That blocks the pawn for one move, and you use that move to bring your own king one step closer.",
      "Repeat until your king arrives. Then win the pawn, and you have the king and queen mate you already know.",
    ],
    tasks: [{
      fen: "8/8/8/8/8/8/3pk3/1Q5K w - - 0 1", side: "w", goal: { kind: "win", until: "noPawns" },
      task: "White to move. Win the pawn.",
      tip: "Check or pin until the king stands on d1, then bring your king one step closer.",
    }, {
      fen: "8/8/8/8/8/8/1pk5/6QK w - - 0 1", side: "w", goal: { kind: "win", until: "noPawns" },
      task: "A pawn on the knight's file. Win it.",
      tip: "Force the king in front of the pawn on b1, then bring your king one step closer each time.",
    }, {
      fen: "1q5k/3PK3/8/8/8/8/8/8 b - - 0 1", side: "b", goal: { kind: "win", until: "noPawns" },
      task: "Now with Black: stop the white pawn and win it.",
      tip: "Check, or pin, until the white king has to stand on d8; then bring your king one step closer.",
    }],
  },
];

/** Puzzle themes for endgame practice, from the Lichess puzzle data. */
export const ENDGAME_THEMES = ["pawnEndgame", "rookEndgame", "bishopEndgame", "knightEndgame", "queenEndgame"];

/** Where passed tasks are kept: "lesson:task" → when it was first passed. */
export const LESSONS_PASSED_KEY = "lessonsPassed";
