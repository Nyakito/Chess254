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

- **Every move labelled.** Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder and Forced, each with its own badge on the board and in the move list.
- **Plain explanations.** One or two sentences per move, such as *"d3 is a miss. Nxh4 would have taken the queen."*, with a 🔊 button to hear them read aloud. The app only states things it has checked on the board or in the engine's line.
- **Full lines, not just one move.** Step through the best line, the line actually played, or another good move, and see what each move does. **Resume** takes you back to the exact point in the game.
- **Arrows that stay readable.** Green for the best move, blue for another good one, never more than three at a time.
- **Accuracy and an evaluation graph** for both players. Tap the graph to jump to a move.
- **Works offline.** After the first load everything works without internet, except fetching new games. You can also paste any PGN or open a `.pgn` file.

Practice only: there are no live games and no other players.

## Install

**Android app:** download [`Chess254.apk`](https://github.com/Nyakito/Chess254/releases/latest/download/Chess254.apk) from the [latest release](https://github.com/Nyakito/Chess254/releases/latest), open it, and allow installing when Android asks. It doesn't need Chrome or the Play Store.

**In a browser:** open **https://nyakito.github.io/Chess254/**. In Chrome on Android you can also choose ⋮ → *Install app* to add it to your home screen.

## How it works

```mermaid
flowchart LR
    U([You]) --> UI[React app]
    UI -- username only --> CC[(chess.com public API)]
    CC -- finished games --> DB[(IndexedDB on your device)]
    UI <--> DB
    UI -- positions --> W[Web Worker]
    W --> SF[Stockfish 19 lite, WebAssembly]
    SF -- scores, best lines --> W
    W --> UI
    OB[Lichess openings list] --> UI
```

1. **Sync.** The app fetches your monthly game archives from chess.com's public API: when it opens, when it comes back to the front, when the internet returns, and every 5 minutes while it's on screen. It fetches every month since the last successful sync, so a new month or weeks with the app closed never skip a game.
2. **Analyse.** Each position goes to Stockfish with a fixed node count and its memory cleared first, so the same game always gets the same review. The engine runs in a Web Worker, so the screen never freezes.
3. **Label.** Engine scores become winning chances from 0 to 1, and each move is labelled by how much winning chance it gave up. Every threshold lives in one file, [`src/review/settings.ts`](src/review/settings.ts).
4. **Store.** The raw engine results are saved, not just the labels. When a threshold changes, saved reviews are re-labelled instantly without running the engine again.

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
- **Engine on the phone.** Reviews are private and work offline, but they use battery. That's why games are analysed only when you open them, never automatically in the background.
- **Lite Stockfish.** The single-threaded lite build is about 2 MB and needs no special server headers. It's weaker than full Stockfish, but still far stronger than any human, which is plenty for labelling moves.
- **Close to chess.com, not identical.** The loss table follows chess.com's public description of its move classification. The cut-offs for the special labels are our own starting values, being tuned against real games. The Lichess openings list has a few thousand named lines, so "Book" ends a little earlier than on chess.com.
- **Browser storage can be cleared.** The app asks the browser to keep its data, and an export option is planned.

## Credits

- **Developer:** [L0ndon-Player](https://www.chess.com/member/L0ndon-Player) on chess.com.
- **Dedication:** this project is dedicated to the **Chess +254 WhatsApp group**.
- **Engine:** [Stockfish](https://stockfishchess.org/) (GPL-3.0), compiled to WebAssembly by [stockfish.js](https://github.com/nmrugg/stockfish.js).
- **Openings:** [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
- **Pieces:** the "cburnett" set by Colin M.L. Burnett, [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- **Board and rules:** [react-chessboard](https://github.com/Clariity/react-chessboard) (MIT) and [chess.js](https://github.com/jhlywa/chess.js) (BSD-2).
- **Built with** React, TypeScript, Vite, Dexie and Capacitor.

Chess +254 is not affiliated with chess.com.

## Licence

[GPL-3.0](LICENSE), because it ships Stockfish. You may use, change and share it, as long as you share your changes under the same licence.

The full product specification is in [`docs/SPEC.md`](docs/SPEC.md).
