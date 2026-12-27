// Public-domain and made-up games for tests and the "sample game" button. No user data.

export { OPERA_GAME } from "../../src/lib/samples";

/** Made up: kingside castling by both sides, en passant, and a promotion. */
export const SPECIAL_MOVES = `[White "Test A"]
[Black "Test B"]
[Result "*"]

1. e4 Nf6 2. e5 d5 3. exd6 e6 4. Nf3 Be7 5. Bc4 O-O 6. O-O b5 7. dxe7 Qd6 8. exf8=Q+ Kxf8 *`;

/** A short stalemate from a set-up position. */
export const STALEMATE = `[FEN "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1"]
[SetUp "1"]
[Result "1/2-1/2"]

1. Qf6+ Kg8 2. Qe7 Kh8 3. Qf7 1/2-1/2`;
