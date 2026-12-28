# Chess +254

A chess training app. Connect a chess.com username and finished games appear automatically, ready to review. Also practise openings, middlegames, endgames, tactics and puzzles. **Practice only: no live games and no matchmaking.** The one place other players appear is the Community leaderboard, which shows public chess.com ratings.

**Claude: this file is the full specification. Build the app from it, starting from an empty folder.** Work through the phases at the end in order, stop after each one so I can try it, and don't add features that aren't listed here. "I", "me" and "my" mean whoever is using the app.

## Name

- Show the name as **Chess +254** everywhere: home screen icon, browser tab, header and About page.
- Name the GitHub repository and project folder **`Chess254`**. The npm package name must be lowercase, so use `chess254` there.
- **Icon:** use my badge artwork, `assets/badge-source.jpg`. `scripts/make-icons.py` turns it into the icon set in `public/icons/`:
  - `icon-192.png` and `icon-512.png`: the full badge on a transparent background.
  - `icon-maskable-192.png` and `icon-maskable-512.png`: the badge on white, shrunk into Android's safe zone (a centred circle 80% wide), so the crown and ribbon are never cropped.
  - `apple-touch-icon.png` (180 px) for iPhones.
  - `favicon-16/32/64.png` and `favicon.ico`: a simpler mark (the crown over the knight on a cream disc), because the badge's text can't be read at tab size.
  - Show the full badge on the About page.
- Put "Not affiliated with chess.com" on the About page.
- The About page dedicates the project to the **Chess +254 WhatsApp group** and names the developer, chess.com player **L0ndon-Player** (linked to their chess.com profile).

## Target

- A web app that installs on my Android phone and also works on my computer (a PWA).
- **Test phone:** Redmi Note 14 on Android 16, using Chrome (install from Chrome, not the Xiaomi browser, so the share target and offline mode work). It's a mid-range phone, so tune the engine's node count on it and keep the UI light.
- Runs in the browser with no server, login, ads or tracking. The only thing it sends out is usernames, to chess.com: mine, to fetch my public games, and, on the Community screen, the club members', to fetch their public ratings.
- Anyone can use it with their own chess.com username. Each person's data stays on their own device.
- After the first load, everything works offline except syncing games. Puzzles work offline once downloaded.
- Ask the browser to keep the data (`navigator.storage.persist()`) once a username is connected, so Android doesn't clear reviews when storage runs low. Show in Settings whether it was granted.
- **Share target:** once installed, Chess +254 appears in Android's share sheet.
  - Sharing a `.pgn` file or PGN text opens it in the review screen, the same way as pasting it.
  - Sharing a chess.com game link syncs my games and opens that game if it's mine. If it isn't one of my games, say so and offer to paste its PGN instead. (The public API has no endpoint for fetching a single game by its link.)
  - Files are shared with a POST, so the service worker must receive it, store the file in IndexedDB and redirect into the app. There's no server to post to.

## Tech

| Part | Use |
|---|---|
| App | React 19, TypeScript, Vite, `vite-plugin-pwa` |
| Board | `react-chessboard` v5 (check its current docs, because v5 changed the API) |
| Rules and PGN | `chess.js` |
| Engine | `stockfish` from npm, **lite single-threaded** build (`stockfish-19-lite-single`, about 1.9 MB) |
| Storage | IndexedDB through `dexie` |
| Review scheduling | `ts-fsrs` (spaced repetition) |
| Tests | Vitest, plus Playwright for the main flows |

- Run Stockfish in a Web Worker so the screen never freezes. Copy its `.js` and `.wasm` files to `public/` and keep their names matching.
- Don't use the multi-threaded build: it needs special server headers.
- Stockfish is GPLv3, so license this project as **GPL-3.0**, include Stockfish's licence, and link its source on an About page.
- A postinstall script copies the engine files from `node_modules/stockfish/bin/` to `public/engine/`, so the copy never drifts from the installed version. Don't commit the copies.

## Main menu

1. **Review** my games
2. **Openings**
3. **Middlegame**
4. **Endgame**
5. **Tactics and puzzles**
6. **Weekly stats**
7. **Progress**

While building, hide menu items and buttons whose feature doesn't exist yet. Nothing should lead to an empty page.

## 1. Game review

### Automatic chess.com sync

**First time:** ask for a chess.com username, never a password. Check it with `https://api.chess.com/pub/player/{username}`, show the profile found, and ask "Is this you?". Save it on the device. Settings can sync now, change the username or disconnect.

**After that, new games appear without pressing anything:**
- Sync when the app opens, when it returns to the front, when the internet comes back, and every 5 minutes while it's on screen. Never run two syncs at once, and wait at least 1 minute between them.
- Fetch `https://api.chess.com/pub/player/{username}/games/archives`, then the newest month it lists. Also fetch any month since the last successful sync, so nothing is missed when a month changes.
- On first connection, load the latest 3 months. Offer a "Load older games" button.
- Use each game's `uuid` (or its `url` if missing) to avoid duplicates. Syncing again must never delete reviews or puzzles.
- Fetch one request at a time, using `cache: "no-cache"` so unchanged months aren't downloaded again. On a 429 response, wait and retry, waiting longer each time.
- Skip variants (`rules` other than `chess`). Only finished games are used, never games in progress.

**What the user sees:**
- A game list, newest first: opponent, both ratings, result, colour played, time control, date and opening. New games have a "New" dot.
- A small "Updated 2 minutes ago" line. If a sync fails, keep showing the saved games with a short message.
- Tapping a game starts its review. Don't analyse every new game automatically, because that drains the phone's battery.
- Changing the username asks whether to keep or remove the old user's data on this device.

**Limits to explain in the app:**
- Chess.com may take a while to publish a finished game, so it might not appear immediately.
- Without a server, sync only works while the app is open. Games played while it was closed appear the next time it opens.

**Check this first:** confirm that a browser can call `api.chess.com` directly from the app's own address. If it's blocked, stop and tell me. The likely fix is a tiny free proxy that only forwards these requests and stores nothing.

**Backup:** also accept a pasted PGN or a `.pgn` file. This must work even if the sync fails. Ask which side I played if neither name matches my username. Pasted games can be reviewed but don't count in the weekly stats.

### Review screen
- **Summary first:** accuracy for both players, an evaluation graph, and a table counting each move label per player.
- **Then move by move:** board, evaluation bar, move list, and back/forward buttons (arrow keys on a computer).
- **On each move:** colour the from and to squares with the label's colour, put its round badge on the corner of the destination square, and show the same badge in the move list.
- Show one or two plain sentences that say **why**, such as "Qh4 is a blunder. It leaves the queen on h4 hanging: Nxh4 wins it for free. Better was Nc6." For inaccuracies, mistakes and blunders, run the opponent's best reply through the same detector as Mistake patterns and name what it does: checkmate, back-rank mate, a fork (and of which pieces), a pin, a skewer, a discovered attack, a free piece, or winning material. With no single tactic, say what the move did to the game from the winning chances ("It throws away a winning position.") and give the strongest reply. Then name the better move and, when the board proves it, what it does ("Better was Nf3, which wins the knight on e5 for free."). Misses, Brilliants and Greats say what the move achieves the same way.
- **Listen:** every explanation is text first, with a speaker button that reads it aloud using the device's own voice (Web Speech API, so it works offline and sends nothing). It's off until tapped, respects the mute button, and is hidden on browsers without speech.
- Draw a green arrow for the best move, with a "Show line" button that plays out the engine's line.
- **Lines in detail:** for a miss, blunder, mistake or inaccuracy (and on request for any move), show the complete line, not just one move:
  - Step through the engine's line on the board, move by move, with each move written out and a short sentence for its idea where one can be checked (for example "wins the knight on f6" or "threatens mate on h7").
  - Show the line I actually played next to it, so the difference is clear.
  - Arrows: green for the best move, and up to two other good moves in a second colour, each with one line on its idea. No more than three arrows at once, so the board stays readable.
  - A **Resume** button always returns to the exact point in the game where I left it.
- **Retry:** on an inaccuracy, mistake, miss or blunder, let me try to find a better move.
- Show progress while analysing, let me cancel, and save finished reviews so they open instantly.
- **Store the raw engine results, not just the labels:** for every position, keep both MultiPV lines (score, mate, best move and PV), the node count and the engine version. Labels and accuracy are computed from those, tagged with the version of the settings file. When the settings change, re-label saved reviews from the stored results without running the engine again. Only a change of node count or engine needs a new analysis.
- While a review or a batch of reviews runs, keep the screen awake (Screen Wake Lock API, where supported), and release the lock when it finishes or is cancelled.

### Move labels

These should feel like the ones on chess.com: same names, same meaning, similar colours, round badges. **Draw the badges as original SVGs. Don't download or trace chess.com's icons, pieces, sounds, logo or characters.**

| Label | Badge | Colour | Meaning |
|---|---|---|---|
| Brilliant | `!!` | teal `#1BACA6` | Best or nearly best move that makes a good piece sacrifice |
| Great | `!` | blue `#5B8BB0` | Critical move that changes the game's outcome |
| Best | star | green `#81B64C` | The engine's top choice |
| Excellent | thumbs up | green `#96BC4B` | Almost as good as best |
| Good | tick | soft green `#95B776` | Solid |
| Book | open book | brown `#A88865` | Known opening move |
| Tricky | `!?` | purple `#9B6BC4` | Good move or inaccuracy that sets the opponent an unusual tactical problem |
| Inaccuracy | `?!` | yellow `#F7C631` | Slightly weak |
| Mistake | `?` | orange `#FF8C1A` | Gives away a real part of the position |
| Miss | cross | pink-red `#FF7769` | Failed to take a winning chance after the opponent's mistake |
| Blunder | `??` | red `#FA412D` | Loses the game or a large advantage |
| Forced | arrow | grey `#8A8A8A` | The only legal move |

Colours are starting points. Always show the symbol too, so the labels don't depend on colour alone.

### How to label a move

Search every position with `MultiPV 2` and a fixed node count, so results are repeatable. Use 100,000 nodes, clearing the engine's hash once at the start of each game and keeping it from one position to the next: on two test games, checked against 1,000,000 nodes, that labels mistakes, blunders and special moves at least as well as 200,000 nodes with a cleared hash, in half the time. Book positions get only 15,000 nodes, since their label doesn't depend on the engine. A saved review made with more nodes is kept, not redone. UCI scores are from the side to move, so convert them all to the moving player's side before comparing.

Turn the engine score `cp` into winning chances from 0 to 1:

```
win(cp) = 1 / (1 + exp(-0.00368208 * cp))
```

A forced mate counts as 1 or 0. For finished positions use the result: checkmate is 1 or 0, a draw is 0.5.

- `before` = win chance after the engine's best move
- `after` = win chance after the move played
- `second` = win chance after the engine's second choice
- `loss` = max(0, before - after), and always 0 when the engine's first choice was played

Also use:

- `rating` = the moving player's rating from the PGN (`WhiteElo` / `BlackElo`). If it's missing, use the rating in my settings, or 1200.
- **Winning** = 0.70 or more, **equal** = 0.40 to 0.60, **losing** = 0.30 or less. The gaps between them stop tiny score changes from flipping a label.
- **Simple recapture** = taking back on the square where the opponent just captured.

Take the **first rule that matches**:

1. **Forced:** only one legal move.
2. **Book:** the position is in the openings data, and every earlier move was book too. The Lichess list has only a few thousand named lines, so Book will stop earlier than on chess.com. The README says so.
3. **Brilliant (!!):** all of these must be true:
   - **Best or nearly best:** `loss` is at most 0.02.
   - **A real piece sacrifice:** the opponent can legally win material by taking. Check this with a capture-exchange count, not just "is it attacked". Giving up only pawns doesn't count.
   - **Adjusted for rating:** the net material offered is at least 2 points when `rating` is below 1600, and at least 3 points from 1600 up (pawn 1, knight and bishop 3, rook 5, queen 9).
   - **Not a bad position afterwards:** `after` is at least 0.45.
   - **Not already completely winning:** `second` is below 0.95. Use `second`, not `before`, because `before` already includes the sacrifice itself.
4. **Great (!):** no sacrifice needed. All of these must be true:
   - `loss` is at most 0.02, and it isn't a simple recapture.
   - It decides the outcome, meaning one of these:
     - **Saves the game:** `after` is at least 0.40, but `second` is losing.
     - **Wins the game:** `after` is winning, but `second` is 0.60 or less.
   - This covers finding the only good move, turning a losing game equal, and turning an equal game into a win. The engine's score never rises because of my own move, so always compare with the second-best move. Don't look for a rise in the score.
5. **Miss:** all of these must be true:
   - The opponent's last move was a mistake, miss or blunder, and it gave me a winning position: `before` is winning, and I wasn't winning before their move.
   - I didn't take the chance: `after` is 0.60 or less, so I'm equal or worse.
   - This comes before Mistake and Blunder, so a missed win is always shown as a Miss.
6. **Tricky (!?):** all of these must be true:
   - **It would otherwise be Good or an Inaccuracy:** `loss` is above 0.02 and at most 0.10.
   - **It sets a problem:** it offers a sacrifice (as in rule 3), or creates a new threat of checkmate, a fork, or winning material. To find threats, give me a second move in a row and see what the engine wins. Skip that test if the opponent is in check, and look at their legal replies instead.
   - **It's hard to answer:** the opponent's second-best reply is at least 0.15 worse for them than their best reply.
   - **Most players at my rating wouldn't find it:** there's no exact way to measure this offline. As a stand-in, require that the move isn't one of the top three in a very shallow search (depth 1 below 1200, depth 2 up to 1800, depth 4 above that).
   - **The engine's best move doesn't create the same type of threat.**
   - It isn't a simple recapture, or a plain retreat of an attacked piece.
7. **Best:** the engine's first choice, or equal to it.
8. Otherwise use `loss`:

| `loss` | Label |
|---|---|
| up to 0.02 | Excellent |
| up to 0.05 | Good |
| up to 0.10 | Inaccuracy |
| up to 0.20 | Mistake |
| above 0.20 | Blunder |

Before showing a **Brilliant**, **Great** or **Tricky**, search that position again with five times the nodes and keep the label only if it still holds. These should be rare.

The loss table and special labels follow chess.com's public description of its Classification V2. The exact numbers in rules 3 to 6 are **starting values, not chess.com's own**, because it doesn't use simple fixed cutoffs for them. Keep every number in one settings file so it's easy to tune. **Results will be close to chess.com but not identical**; the README says so. (The app itself doesn't show this disclaimer, by my choice.)

### Accuracy

For each move, with win chances as percentages (0 to 100):

```
accuracy = 103.1668 * exp(-0.04354 * lossPercent) - 3.1669     (keep within 0 to 100)
```

Show the average for each player, excluding book and forced moves.

### Learn from my mistakes
- Turn each of my mistakes, misses and blunders into a puzzle starting from the position before the error. Skip positions with several equally good answers.
- Bring puzzles back with spaced repetition until I solve them reliably.

## 2. Openings

- **Data:** the TSV files from `github.com/lichess-org/chess-openings` (CC0), with columns `eco`, `name` and `pgn`. Convert them to JSON at build time.
- **Browse and search** by name, and step through any line on the board.
- **Learn:** play my side while the app plays the other. If I go wrong, show the right move and repeat it later with spaced repetition.
- **Starter set**, each with a few main lines and the ideas behind them:
  - White: Italian Game, Queen's Gambit, London System
  - Black: Caro-Kann, Sicilian Defense, French Defense, King's Indian Defense
- **My openings:** which ones I play in my synced games, my score in each, and where I usually leave book.

**As built (v0.5.0)**
- `scripts/build-openings.ts` also writes `opening-lines.json` (every named line as SAN, about 50 KB compressed), cached offline.
- Starter set: three lines per opening, in `src/openings/courses.ts`, with original idea text. A test checks that every position is in the book, the last named position has exactly the name given, and Stockfish rates no learner move as an inaccuracy or worse.
- Learn: a new line plays itself once, then I play my side and the other side replies by itself. A wrong move shows in red and goes back, then the book move is shown with an arrow and I play it. The first full run is graded (no slips Good, one Hard, more Again) with `ts-fsrs` in its own table; Redo doesn't change the schedule. Lines due today are on the Openings screen and the home tile.
- Browse: search by name, ECO code or first moves, step through any line, then learn it as White or Black.
- My openings: grouped by my colour and opening family. For each game, sync stores how many plies were book and the first move out of book; older games get it the first time My openings opens. Shows W/D/L and score, the main variations, who left book first and around which move, and my most common move out of book (when it happened at least twice in the same position), with the book moves there and a link to that moment in the game.

## 3. Middlegame

- **Themed practice** from the puzzle data's `middlegame` theme, combined with themes such as `kingsideAttack`, `sacrifice`, `defensiveMove` and `quietMove`.
- **Short lessons:** weak squares, open files, outposts, pawn structure, bad pieces, king safety, when to trade.
- **Play it out:** start from a middlegame position and play against Stockfish at a level I choose.

## 4. Endgame

- **Lessons, in this order:** king and queen mate, king and rook mate, opposition, king and pawn against king, Lucena, Philidor, basic queen against pawn.
- Each lesson has a short explanation, then I play it out against full-strength Stockfish. I pass by winning, or by drawing if the position is a draw.
- **Themed puzzles:** `pawnEndgame`, `rookEndgame`, `bishopEndgame`, `knightEndgame`, `queenEndgame`.

**For all lessons:** write original text. Don't copy lessons from chess.com or books. Add an automated test that every lesson position is legal and that Stockfish agrees with its stated result.

## 5. Tactics and puzzles

- **Data:** `lichess_db_puzzle.csv.zst` from `database.lichess.org`. Confirm its licence on that page and credit it on the About page.
- The full file has millions of puzzles, far too many for a phone. Write a script that picks about 50,000 popular ones spread evenly across ratings and themes, and splits them into small JSON files loaded as needed. Run the script on my computer and **commit the small JSON files**, so builds are repeatable and CI never downloads the full file. Don't commit the full download. Add a "Download puzzles for offline use" button that shows the size first.
- **Important:** the `FEN` is the position **before the opponent's move**. Play the first move in `Moves` automatically. My solution starts at the second move.
- Accept any move that gives checkmate, even if it differs from the listed solution.

**Modes**
- **Rated:** puzzles near my level, with my own puzzle rating
- **By theme:** fork, pin, skewer, discovered attack, mate in 1, 2 and 3, back-rank mate and so on
- **Rush:** as many as possible in 3 or 5 minutes, ending at three wrong
- **My mistakes:** puzzles made from my own games

Unlimited puzzles, with a hint button and the full solution after each one.

**As built (v0.4.0)**
- `scripts/build-puzzles.py` keeps puzzles with Popularity ≥ 85, at least 300 plays, a rating deviation ≤ 100 and 2 to 12 moves. Each 100-point band from 500 to 2800 gets an equal share, and each band first gets an equal share of every theme the app offers. Rows are `[id, fen, moves, rating, theme indexes]`, with the theme names in `meta.json`.
- Puzzle rating: Elo against the puzzle's Lichess rating, starting at 1500. K is 60 for the first 10 puzzles, 40 up to 20, then 20. A hint, a wrong move or "Show solution" counts as a miss. Each puzzle is rated once, on the first try; Redo and repeats don't change it. By-theme puzzles are rated too; Rush is not.
- Puzzles come from my own rating band first, then neighbouring bands, skipping ones already tried.
- Rush starts near 600 and gets harder with each puzzle. Best scores are kept for 3 and 5 minutes.
- A wrong move goes where it was played, in red, then goes back by itself so I can try again. This applies to every puzzle in the app, including "From my games". Every puzzle except Rush has Redo.
- On the web, puzzle files are cached as they are played. "Download puzzles for offline use" fills the same cache with all of them, after showing the size. The Android app includes them, so the button isn't shown there.

## 6. Weekly stats

A report for each week, Monday to Sunday in the user's local time, using each game's `end_time`. Open on the current week, with arrows for earlier weeks. Show the change from the week before next to each main number. Add a filter for all games, bullet, blitz, rapid or daily.

**Available as soon as games sync**

| Stat | How to work it out |
|---|---|
| Games played | Total, with wins, draws, losses and win rate |
| Rating gained or lost | Separately for bullet, blitz, rapid and daily, rated games only. Never add them together. |
| Most played opening as White | Opening family, number of games and score |
| Most played opening as Black | Same |
| Best and worst opening | By score, only openings played at least 3 times that week |
| Strongest opponent | Highest-rated opponent faced, with the result and a link to the review |
| Weakest opponent | Lowest-rated opponent faced, with the result and a link to the review |
| Best win | Highest-rated opponent beaten |
| Toughest loss | Lowest-rated opponent lost to |
| Average opponent rating | Per time control |
| Results by colour | Win rate as White and as Black |
| How games ended | Checkmate, resignation, time, draw types and so on |
| Longest winning streak | Within the week |
| Best day and time to play | Highest win rate, only where there are at least 5 games |
| Time played | Only if it can be worked out from the PGN's start and end times, and not for daily games |

**Rating change:** chess.com gives the player's rating **after** each game. Subtract the rating from their last rated game before this week from the rating in their last rated game this week, in the same time control. If there is no earlier game, load older months to find one. If there still isn't one, measure from the first game of the week and say so.

**Needs reviewed games**

| Stat | How to work it out |
|---|---|
| Brilliant, Great, Tricky, Miss, Mistake and Blunder | The user's own moves only, as totals and per game |
| Average accuracy | Overall, as White and as Black |
| Most accurate game | With a link to the review |
| Accuracy by phase | Opening, middlegame and endgame |
| Best move of the week | A Brilliant, or else a Great, shown on a small board |
| Costliest blunder | The largest `loss`, with a "Practise this" button |

- These need the engine, so offer a **"Review this week's games"** button. It reviews the remaining games one by one, shows progress, can be paused, and carries on later where it stopped.
- Always show how complete the numbers are, such as "From 8 of 12 games". Never show 0 blunders for a week with no reviewed games. Show "Not reviewed yet" instead.

**Also include**
- Puzzles solved and practice days that week
- One suggestion based on the week's numbers, such as "You missed 5 winning chances. Practise tactics.", with a button that opens that practice
- A friendly message for a week with no games

Tapping any stat shows the games behind it.

## 7. Progress

- Puzzle rating over time, accuracy over my reviewed games, and my daily streak
- My weakest three themes, each with a "Practise this" button
- Export and import all my data as one file, because clearing the browser deletes it

## Practice opponent

Used for "Play it out" only. Offer levels from beginner to full strength. Read the supported `UCI_Elo` range from the engine's `uci` output instead of assuming it, and use `Skill Level` with a small node limit for weaker levels.

## Look and feel

- Dark theme with a green and cream board, large and clean, familiar to a chess.com user but clearly its own app with its own name.
- **Polish matters:** every screen, menu and the pieces should look finished, not like a prototype: consistent spacing and type, icons instead of bare text where it helps, clear pressed and loading states, and smooth transitions. Use react-chessboard's default pieces throughout: the "cburnett" set by Colin M.L. Burnett (CC BY-SA 3.0), credited on the About page and in the README.
- Phone first: board at full width, controls within thumb reach. On a computer, put the panel beside the board.
- Every screen except home has a back button at the left of the top bar and a home button at the right, so there's always a way back.
- Drag pieces or tap to move, show legal moves as dots, highlight the last move, and allow flipping the board.
- Smooth piece movement and simple move sounds, with a mute button.

## Mistake patterns

Look across all my reviewed games and say what keeps going wrong, for example "6 of your last 20 mistakes let your opponent play a knight fork". Then give me puzzles for exactly that.

- For each of my mistakes and blunders, take the engine's best reply in the position after my move: that's what punished me ("allowed"). For each Miss, take the engine's best line in the position before my move: that's what I missed.
- Name the idea by checking the board, never guessing. In this order: checkmate (back-rank mate when the mate is a rook or queen along the king's back rank), a free piece (a capture that wins at least a minor piece by exchange count), then, only if the line wins at least 2 points of material: fork (the moved piece attacks two targets worth taking, by piece), pin or skewer (a bishop, rook or queen lines up two pieces), discovered attack, or just "won material". Anything else is a positional slip and gets no drill.
- The headline counts the most common idea among the last 20 slips, and only when it happens at least twice.
- **Puzzles:** for an "allowed" slip, I play my opponent's winning reply from the position after my move, so I learn to see it. For a "missed" slip, I find the move I missed. Skip positions where the second-best move is within 0.10 of the best, unless the answer is mate. Accept the engine's move or any checkmate. Hint names the idea and rings the piece to move. After solving, the rest of the line plays itself.
- Schedule every puzzle with `ts-fsrs`: a miss or "Show answer" comes back soon, a solve later. This is "My mistakes" from Phase 5, built early.

## Time trouble

chess.com PGNs have `[%clk h:mm:ss]` after every move. For reviewed bullet, blitz and rapid games with a clock on every move:

- Time spent on a move = my clock before it − my clock after it + the increment. Each side starts on the base time from `TimeControl`.
- Mistakes, misses and blunders as a share of my moves, by time left before the move: under 10 s, 10 to 30 s, 30 s to 1 min, over 1 min. Leave out book and forced moves.
- A one-line verdict comparing under 30 s with the rest, only when each side has at least 10 moves.
- My five longest thinks (at least 30 s and a tenth of the base time), with the move's label, linked to the review at that move.
- The share of my thinking time in the opening (moves 1 to 12), middlegame and endgame (from move 31), and how many games I lost on time (all synced games, reviewed or not).
- Daily games and PGNs without clocks aren't counted, and the screen says so.

## Shareable weekly card

A "Share my week" button on the weekly report draws a 1080×1920 picture (a WhatsApp or Instagram status) on a canvas: the Chess +254 badge, the week, my username, wins, draws and losses, rating change per time control, Brilliant and Great counts, accuracy, and the best move of the week on a small board with the cburnett pieces. With no Brilliant or Great that week, show the week's facts there instead. The footer carries the app's address so others can find it.

- In the Android app, share it through the system share sheet (`@capacitor/share`, after writing it to the cache folder with `@capacitor/filesystem`). In Chrome, use the Web Share API with the file. Elsewhere, download it.
- Never put a number on the card that isn't backed by reviewed games.

## Community

A leaderboard of the **Chess +254 club on chess.com** (`chess.com/club/chess-254`), highest rated first, with tabs for rapid, blitz, bullet and daily.

- There's no server, so "everyone using the app" can't be known. The club's members stand in for it: `/pub/club/chess-254/members`.
- chess.com currently refuses to list this club's members (it answers 403). While it does, the screen shows only "Community" and **Coming soon**, with no explanation, and the home tile carries a "Coming soon" tag. The app checks again once a day and switches it on by itself.
- Ratings come from `/pub/player/{username}/stats` (`chess_rapid.last.rating` and so on), fetched one at a time, cached, and refreshed at most once a day, filling the list in as they arrive.
- Mark my own row, show my rank, and link each name to its chess.com profile.

## Background reviews

The weekly report, mistake patterns and time trouble need reviewed games. Each shows how complete its numbers are ("From 8 of 12 games") and a button that reviews the rest one by one, newest first, on the device. It can be paused, carries on later where it stopped, keeps the screen awake, and waits while a review screen is using the engine.

## Next ideas

Not built yet; in no particular order.

- **Daily plan:** 10 minutes a day: 5 puzzles, 1 old mistake and 1 opening line.
- **Guess the move:** play through famous games and try to find the master's move.
- **Goals and badges:** "Reach 1200 rapid" or "7-day streak".
- **Board vision trainer:** quick games for learning square names and seeing knight moves.
- **Compare with a friend:** my weekly stats next to another username's.

## Phases

Finish, test and show me each phase before starting the next.

1. **Board and engine:** paste a PGN, step through it, and see the evaluation bar.
2. **Game review**, in two parts:
   - **2a:** automatic chess.com sync and the game list, openings data (needed for the Book label and opening names), the basic labels (Forced, Book, Best, Miss and the loss table), badges, accuracy and the graph, with raw engine results stored.
   - **2b:** Brilliant, Great and Tricky, the re-check at five times the nodes, explanations and retry. Then compare 5 to 10 games with their chess.com reviews together with me, and tune the settings file.
3. **Weekly stats.** Leave out puzzle and practice numbers until those features exist. Built in v0.3.0 together with mistake patterns, time trouble, the weekly card and Community. Phase 2b's Brilliant, Great, Tricky, the five-times re-check and Retry are built (v0.9.0); tuning against chess.com reviews is still to do, together with me.
4. **Puzzles:** the data script, rated and themed modes, and rush. Built in v0.4.0.
5. **My mistakes:** puzzles from my games, with spaced repetition.
6. **Openings:** browsing, learning lines and my openings. Built in v0.5.0.
7. **Endgame and middlegame.** Built: seven endgame lessons, seven middlegame lessons with Play it out at eight levels, and themed puzzles for both.
8. **Progress, offline use, installing on my phone, and the share target.** Then publish it, as described below. Built: Progress, export and import, share target (browser and Android), Install app button.

## Publishing on GitHub

This will be a pinned project, so it should look good to someone seeing it for the first time.

- Make small, clear commits throughout the build, not one big "initial commit". Ask me before creating the repository or pushing.
- At the end, move this file to `docs/SPEC.md` and write a new public `README.md`: a GIF at the top, a live link, what the app does, how to run it, a simple diagram of how it works, and a "Tradeoffs" section.
- Set a one-line repository description, because it shows on the pin.
- Add a GitHub Actions workflow that runs the tests, with its badge in the README.
- Host it free on GitHub Pages. Build and deploy it from the same workflow (`actions/upload-pages-artifact` and `actions/deploy-pages`) after the tests pass. Never commit built files or keep a `gh-pages` branch. The address will be under `/Chess254/`, so set Vite's `base` and check that the engine, puzzle files and installed app all load from there.
- Never commit my games, username or other personal data. Use made-up or public sample games in tests and screenshots.
- Explain the main design decisions to me in plain words as you go, so I can talk about them in an interview.

## Tests that must pass

- Label tests run against a **fake engine** that returns recorded MultiPV results, so they're fast and give the same answer every time. A smaller, slower suite checks the recorded positions against real Stockfish.

- [x] Each label has at least one example position, including these (`tests/unit/classify.test.ts`; the re-check with real Stockfish in `tests/unit/recheck.test.ts`).
  - Brilliant: a rook sacrifice that forces checkmate
  - Not Brilliant: a sacrifice that loses, and one played when already completely winning
  - Great: the only move that stops checkmate, with no sacrifice
  - Miss: the opponent hangs their queen and I play something else
  - Tricky: a quiet queen move that threatens checkmate
  - Not Tricky: a simple recapture, and a plain retreat
- [x] Scores are correct for both White's and Black's moves (`score.test.ts`, `classify.test.ts`)
- [x] Checkmate, stalemate, castling, en passant and promotion all work in review and puzzles (`pgn.test.ts`, `puzzles.test.ts`)
- [x] Puzzles start on the correct side, and other checkmates are accepted (`puzzles.test.ts`, `puzzles.spec.ts`)
- [x] New games appear after reopening the app, with no duplicates and no lost reviews (`sync.test.ts`)
- [x] Sync works across a month change, and after the app has been closed for several weeks (`sync.test.ts`)
- [x] Weekly stats match a hand-checked set of sample games, including games near midnight on Sunday (`insights.test.ts`)
- [x] Rating change is right for a week with one game, and for a week with several time controls (`insights.test.ts`)
- [x] Partly reviewed weeks show how many games were counted (`insights.spec.ts`)
- [x] An unknown username shows a clear message (`sync.test.ts`, `review.spec.ts`)
- [x] A failed sync or missing internet shows a clear message, and pasted PGNs still work (`sync.test.ts`, the offline test in `review.spec.ts`)
- [ ] Reviewing a 40-move game doesn't freeze the screen on my phone. *The engine runs in a Web Worker; still to confirm on the Redmi.*
- [x] Changing a threshold in the settings file re-labels a saved review without running the engine (`classify.test.ts`)
- [ ] A shared `.pgn` file and shared PGN text both open in review, and a shared link to someone else's game shows a clear message. *Text and links are tested in the browser (`share.spec.ts`); the Android share still needs a check on the phone.*
- [x] Every endgame and middlegame lesson position is legal, and Stockfish agrees with its stated result (`lessons.test.ts`)
- [x] Export, then import, gives back exactly the same data, and bad files are refused (`backup.test.ts`, `progress.spec.ts`)
