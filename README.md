<p align="center">
  <img src="docs/media/badge.png" alt="Chess +254 badge" width="140">
</p>

<h1 align="center">Chess +254</h1>

<p align="center">
  <b>Review your chess.com games with Stockfish, right on your phone.</b><br>
  No server, no login, no ads. Your games and reviews never leave your device.
</p>

<p align="center">
  <a href="https://github.com/Nyakito/Chess254/actions/workflows/ci.yml"><img src="https://github.com/Nyakito/Chess254/actions/workflows/ci.yml/badge.svg" alt="Tests"></a>
  <a href="https://github.com/Nyakito/Chess254/releases/latest"><img src="https://img.shields.io/github/v/release/Nyakito/Chess254?label=Android%20APK" alt="Latest APK"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-GPL--3.0-blue" alt="GPL-3.0"></a>
</p>

<p align="center">
  <a href="https://github.com/Nyakito/Chess254/releases/latest/download/Chess254.apk"><b>⬇ Download for Android (APK)</b></a>
  &nbsp;·&nbsp;
  <a href="https://nyakito.github.io/Chess254/"><b>Open in your browser</b></a>
</p>

<p align="center">
  <img src="docs/media/demo.gif" alt="A game playing out on the board while it is analysed, then reviewed move by move" width="320">
</p>

---

## What it does

Connect your chess.com username and your finished games appear by themselves, ready to review. Tap one and you watch it play out on the board while Stockfish analyses it on your phone. Then go through it move by move:

- **Every move labelled.** Brilliant, Great, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder and Forced, each with its own badge on the board and in the move list.
- **Plain explanations.** One or two sentences per move, such as *"d3 is a miss. Nxh4 would have taken the queen."*, with a 🔊 button to hear them read aloud. The app only states things it has checked on the board or in the engine's line.
- **Full lines, not just one move.** Step through the best line, the line actually played, or another good move, and see what each move does. **Resume** takes you back to the exact point in the game.
- **Arrows that stay readable.** Green for the best move, blue for another good one, never more than three at a time.
- **Accuracy and an evaluation graph** for both players. Tap the graph to jump to a move.
- **Works offline.** After the first load everything works without internet, except fetching new games. You can also paste any PGN or open a `.pgn` file.

Then learn from all your games together:

- **Mistake patterns.** The app looks across your reviewed games and tells you things like *"6 of your last 20 mistakes let your opponent play a knight fork"*. Forks, pins, skewers, free pieces and mates are found by checking the board. Then it gives you puzzles made from those exact positions, brought back with spaced repetition until you get them right.
- **Time trouble.** chess.com saves your clock after every move. See how many mistakes you make with under 30 seconds left, and the moves you spent too long on.
- **Weekly report.** Your week in numbers: results, rating change per time control, openings, opponents, brilliants and blunders, best and costliest moves.
- **Share my week.** A picture of your week, sized for WhatsApp and Instagram status, with your best move on a small board.
- **Community (coming soon).** The Chess +254 club on chess.com as a leaderboard, highest rated first, for rapid, blitz, bullet and daily. It switches on by itself once chess.com shares the club's member list.
- **Puzzles.** About 50,000 popular puzzles from the Lichess puzzle database. **Rated** puzzles near your level with your own puzzle rating, puzzles **by theme** (forks, pins, mates in 1, 2 and 3, endgames and more), and **Rush**: as many as you can in 3 or 5 minutes, ending at three wrong. Your opponent's move plays itself, any checkmate counts, and a wrong move shows in red before going back. Hint, solution, Redo and the full solution after each one. Download them all for offline use in the browser; the Android app already has them.
- **Openings.** Seven starter openings with three main lines each and the idea behind them: the Italian, Queen's Gambit and London as White; the Caro-Kann, Sicilian, French and King's Indian as Black. Watch a line once, then play your side while the app plays the other. A wrong move goes back and the book move is shown, and lines come back with spaced repetition. Browse and search all of Lichess's 3,900 named lines and learn any of them. **My openings** shows what you play as White and as Black, your score in each, who leaves book first, and the move you usually play where you leave it.
- **Endgames.** Seven lessons in order: king and queen mate, king and rook mate, opposition, king and pawn against king, the Lucena, the Philidor, and queen against pawn. Read a short lesson, then play it out against Stockfish at full strength. You pass by winning, or by holding the draw when the position is a draw. Take back a move or start again any time, and passed lessons get a tick. Plus endgame puzzles by type.
- **Middlegame.** Seven short lessons in real positions from well-known openings: weak squares, outposts, open files, the isolated queen's pawn, bad pieces, king safety and when to trade. Squares and plans are marked on the board. Then **play it out** from that position as White or Black against Stockfish, from Beginner to full strength. Plus middlegame puzzles by theme.
- **Progress.** A daily streak, your puzzle rating and your game accuracy over time, and your three weakest puzzle themes, each with a "Practise this" button. A theme counts as weak when you solve fewer of its puzzles than your rating predicts.
- **Back up your data.** Export everything (games, reviews, ratings, lessons, openings) as one file, and import it on another phone.
- **Share a game to the app.** Share PGN text to the installed app and it opens in review. The Android app also takes `.pgn` files, from a file manager or a chat. A link to a game you've already synced opens that game.
- **Review in the background.** Review your latest games one after another, pause, and carry on later.

Practice only: there are no live games and no matchmaking.

## How it works

Everything runs on the phone. The only network calls are to chess.com's public API, for your games and the club's ratings, and to this site, for puzzle files the first time they're used.

```mermaid
flowchart LR
  CC[(chess.com<br>public API)] -- games, as PGN --> Sync
  Share[Shared PGN<br>or .pgn file] --> Paste[Paste / open]
  subgraph Phone [On the phone]
    Sync[Sync] --> DB[(IndexedDB:<br>games, reviews, progress)]
    Paste --> DB
    DB --> Review[Review]
    Review <-- positions / best lines --> SF[Stockfish<br>in a Web Worker]
    Review --> DB
    DB --> Insights[Patterns, time trouble,<br>weekly report, Progress]
    Lessons[Puzzles, openings,<br>endgame and middlegame] <--> SF
    Lessons --> DB
    DB <--> Backup[Export / import<br>one JSON file]
  end
  Files[(Puzzle and opening files<br>bundled or cached)] --> Lessons
```

- **Sync** asks chess.com for new months of games when the app opens, at most once a minute, and never twice at the same time.
- **Review** sends each position to Stockfish, which runs in a Web Worker so the screen never freezes. The raw engine results are stored, so changing a label threshold re-labels old reviews without running the engine again.
- **One engine** is shared by the whole app. Searches queue up, and a game against the engine at a weaker level resets to full strength afterwards, so it can't weaken a review.

## Install

**Android app:** download [`Chess254.apk`](https://github.com/Nyakito/Chess254/releases/latest/download/Chess254.apk) from the [latest release](https://github.com/Nyakito/Chess254/releases/latest), open it, and allow installing when Android asks. It doesn't need Chrome or the Play Store.

**In a browser:** open **https://nyakito.github.io/Chess254/**. In Chrome on Android you can also choose ⋮ → *Install app* to add it to your home screen.

## Run it yourself

You need Node.js 24 or newer.

```bash
git clone https://github.com/Nyakito/Chess254.git
cd Chess254
npm install            # also copies the Stockfish engine into public/engine/
npm run dev            # then open http://localhost:5173/Chess254/
```

| Command | What it does |
|---|---|
| `npm test` | Unit tests: move labels, sync, PGN parsing, the engine wrapper |
| `npm run test:e2e` | Browser tests on phone and desktop screen sizes, including offline use |
| `npm run build` | Production build for GitHub Pages, in `dist/` |
| `npm run android:apk` | Android APK (needs a Java 21 JDK and the Android SDK) |

Pushing to `main` runs the tests and deploys to GitHub Pages. Pushing a tag such as `v0.3.0` builds a signed APK and attaches it to a GitHub Release.

## Tradeoffs

- **No server.** Nothing to host or pay for, and your data stays on your device. The cost: games sync only while the app is open, so games played while it was closed appear the next time you open it.
- **Engine on the phone.** Reviews are private and work offline, but they use battery. That's why games are analysed only when you open them or press "Review", never on their own.
- **A leaderboard without a server.** The app can't know who else uses it, so Community lists the Chess +254 club's members and fetches their public ratings one at a time. chess.com doesn't share that club's member list yet, so it shows "Coming soon" and checks again daily.
- **Patterns from the board, not guesses.** A fork or pin is only named when the position proves it. Mistakes with no clear tactic are counted as positional slips and get no drill.
- **Lite Stockfish.** The single-threaded lite build is about 2 MB and needs no special server headers. It's weaker than full Stockfish, but still far stronger than any human, which is plenty for labelling moves.
- **Close to chess.com, not identical.** The loss table follows chess.com's public description of its move classification. The cut-offs for the special labels are our own starting values, being tuned against real games. The Lichess openings list has a few thousand named lines, so "Book" ends a little earlier than on chess.com.
- **Endgames judged by Stockfish's own score.** The app carries no endgame tablebases (they are far too big). A lesson's win counts as still on while Stockfish scores it at +2 or a forced mate for you, and a draw is held while it stays above −3 for at least 12 to 15 of your moves. A test checks every lesson position against Stockfish before it ships.
- **Browser storage can be cleared.** The app asks the browser to keep its data, and Settings can export everything as one file. Import replaces what's on the device instead of merging, so the result is always exactly the file.
- **Updates on Android are manual.** The APK isn't in the Play Store, so a new version is installed by downloading it again. The web version updates itself.

## Credits

- **Developer:** [L0ndon-Player](https://www.chess.com/member/L0ndon-Player) on chess.com.
- **Dedication:** this project is dedicated to the **Chess +254 WhatsApp group**.
- **Engine:** [Stockfish](https://stockfishchess.org/) (GPL-3.0), compiled to WebAssembly by [stockfish.js](https://github.com/nmrugg/stockfish.js).
- **Openings:** [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
- **Puzzles:** the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0). `scripts/build-puzzles.py` picks about 50,000 of them into `public/puzzles/`.
- **Pieces:** the "cburnett" set by Colin M.L. Burnett, [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- **Board and rules:** [react-chessboard](https://github.com/Clariity/react-chessboard) (MIT) and [chess.js](https://github.com/jhlywa/chess.js) (BSD-2).
- **Built with** React, TypeScript, Vite, Dexie and Capacitor.

Chess +254 is not affiliated with chess.com.

## Licence

[GPL-3.0](LICENSE), because it ships Stockfish. You may use, change and share it, as long as you share your changes under the same licence.

The full product specification is in [`docs/SPEC.md`](docs/SPEC.md).
