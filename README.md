# Outpost — offline chess coach

Outpost is a chess training app for intermediate and advanced players. It runs entirely on your device, including a Stockfish 18 engine compiled to WebAssembly (multi-threaded where the browser allows it), so it works offline once installed. On iPhone you install it from Safari as a home-screen app.

## What it does

**Learn with Rookie.** The Learn tab is a Duolingo-style path from about 300 to 2000, taught by Rookie, a little rook. It has four levels (Basics, Beginner, Intermediate, Expert), 20 units and 80 short lessons. Each lesson mixes small steps: Rookie explains an idea on a board, walks through a line move by move (Morphy’s Opera Game, Légal’s mate, Philidor’s legacy, the Greek gift, the minority attack…), asks you to find the move or answer a question, then hands you real puzzles on the same idea from the puzzle database, rated for your level. Every unit ends with an eight-puzzle unit test. You earn XP, stars, a streak and a daily goal. Every lesson is open: start where you like and scroll anywhere on the path.

**How lessons are taught.** Every lesson, on the Learn path and in Train, plays on one fixed screen that never scrolls: Rookie's speech bubble, the board as large as the screen allows, and a bar of buttons. Rookie says everything in short beats, and reads them aloud (the speaker button mutes him); the words fill in as he speaks. Every square or move he names lights up on the board in the same colour as its underline: teal arrows for the move being shown, coral arrows for what it attacks (checks, forks, pins, skewers, discovered attacks), gold rings for squares he talks about, with a tactic label such as "Fork" when a move is one. Walk-throughs play a line move by move with these arrows. In "Your turn" tasks you play the whole forcing line, not just the first move; a wrong move shows the opponent's answer before it's taken back, Hint circles the piece and Show me draws the move, and once solved Rookie goes back to the key position and explains why it works.

**Placement game.** After the quiz you play one practice game against Rookie. Rookie opens at full strength, then gets a little sloppier every few moves: small inaccuracies, then real mistakes, then hanging pieces. Your average centipawn loss, your accuracy, how you came out of the strong opening phase and how many of Rookie's gifts you punished give a rough rating, blended with the level you gave in the quiz (less so the longer the game). That rating suggests a starting unit, which you can move easier or harder at any time. The game is saved to your games so you can review it.

**Your chess personality.** An eight-question quiz finds your style (The Attacker, The Wall, The Gambiteer, The Professor, The Hypermodern or The All-rounder), your starting level, the weakness to focus on and a daily goal. It then picks a starter repertoire for White, against 1.e4 and against 1.d4 to suit your style and level; you can swap any of them. Lessons on that repertoire are woven into the path from your starting level on, one line at a time. Each one ends with you playing the line from memory, and its moves go into the repertoire trainer’s spaced-repetition schedule.

**Your repertoire grows with you.** Practising the repertoire cycles through every line you've learned, the ones most in need of review first, before any line repeats. Once you know a line well (every move reviewed at least twice) and play it cleanly, Rookie adds to it with the engine, at most once a session: either one move deeper (the opponent's best reply, sometimes the engine's second or third choice, and your best answer) or a new branch where the opponent can choose (the engine's second or third choice, never more than 1.5 pawns worse than the best, with your best answer). New moves are taught the first time you meet them. "My repertoires" lists the openings you're learning: switch lines on or off, see and remove what Rookie added, reset progress, remove an opening, or make an editable copy to change any move. Your Learn plan's three openings can be swapped from the Learn tab.

**Coach check-in.** Like a coach going through your games, it compares your recent games with your plan. Did you play your repertoire? Where did you, or your opponent, leave it? In reviewed games, which forks, pins, skewers, discoveries, mates and loose pieces did you miss or allow, set against the lessons you’ve done on them? Every finding links to the game position, a drill or the right lesson.

**Play the coach.** Ten bot levels, from about 800 to full-strength Stockfish, and six playing styles: Balanced, The Attacker, The Wall, The Gambiteer, The Professor and The Hypermodern. A style gives the bot its own opening repertoire and a taste for certain moves (checks and pawn storms, safe trades, quiet improving moves, fianchettoes) among those its level would consider anyway, so it plays differently without getting stronger or weaker. With the live coach on, every move you make is graded (`!!`, `!`, `★`, `?!`, `?`, `??`…) and explained in plain language: what the move does, what it allowed, and what was better. Tiered hints go from a threat check, to the plan, to candidate pieces, to the best move. Take back a mistake and try again.

**Choose how much coaching you get.** Tap the sliders button in a game, or go to Settings, to switch three things on or off:

- **Live coach** grades every move.
- **Position talk** tells you what matters before you move.
- **Evaluation bar & numbers** hides or shows the engine's score.

**Break it down.** After any move (most usefully a blunder), tap *Break it down*. You leave the game for a step-by-step walkthrough:

1. What your move did.
2. How the opponent punishes it, played out move by move.
3. Up to three better options, each with its reasons and a line you can step through. You can also try your own move and the coach grades it.
4. A takeaway, with what you should have noticed before moving.

**What matters here.** The coach describes a position's themes without ever naming the move to play: pieces under attack, loose pieces, pins against you or your opponent, pin and skewer lines, knight-fork squares, back-rank weakness, king safety, development, the centre and space, doubled or weak pawns, passed pawns, bad bishops, open files and outposts. *Look deeper* adds what the engine sees: the opponent's threat, the fact that a tactic exists (and which kind), and moments where only one move holds. Tap a theme to highlight its squares on the board.

**Endgame Rush.** Like Puzzle Rush, but for the basic mates: queen, rook, two bishops, bishop and knight, and queen or rook against a pawn, played out against the engine and getting harder as you go (3 minutes, 5 minutes or survival). Each of the 248 positions has a par, the fewest moves to mate with perfect play, taken from the Lichess endgame tablebase. A mate is worth 100 points, plus 100 for mating in par, 50 for one move over and 25 for two. You have three lives; a stalemate, losing a piece, letting the pawn queen or taking far too long costs one. Rebuild the positions with `scripts/build-endgame-rush.ts`.

**Puzzles.** 31,205 puzzles curated from the Lichess puzzle database (CC0), stored on the device:

- Rated puzzles that adapt to your puzzle rating, and a daily puzzle.
- Puzzle Rush: 3 minutes, 5 minutes or survival.
- 44 tactical themes to practise.
- Puzzles from real games in each library opening, and from master games.
- Every puzzle is tagged with the side you play, so any set can be practised as White or as Black only, and with its tactics. Lichess's own theme tags are used where they name a tactic. Where they don't, tactics are worked out from the solution moves (fork, pin, skewer, discovered attack, double check, hanging piece, sacrifice, promotion).
- Puzzles whose source game has an opening recorded (about a third) carry its family and variation, giving sets for 120 openings. Repertoire lessons on the Learn path use puzzles from your opening where you play your side.
- Missed puzzles go into your review deck.

To rebuild the set, run `scripts/build-puzzles.py`, then `scripts/tag-puzzles.ts`.

**Premoves.** Queue your next move while the bot is thinking; it plays the moment it becomes legal (tap elsewhere to cancel).

**More ways to play.** Chess960 (random or numbered start positions, the engine plays in Chess960 mode), Fog of War (you only see squares your pieces can reach, there is no check, and you win by capturing the king; fog bots play only from what they can see), two players on one device (the board turns to the player to move, or a face-to-face table mode with Black's pieces upside down, and a privacy screen between moves in Fog of War), a chess clock for over-the-board games, and blindfold games against the coach with fading or hidden pieces and a hold-to-peek button. Two-player games are saved to Games for a coach review.

**Timed games.** Time controls from 1+0 to 30+20. The bots manage their clocks like people: fast in known positions and on forced moves, slower in sharp ones, quicker the stronger they are, and they slip a little when short of time.

**Classic games.** 17 annotated immortal games. Replay them with commentary, or play the winner's side and find the key moves. Each opening also has a History tab with its namesake, how the theory evolved, and model games.

**Train a repertoire in two phases.** Every library opening and every repertoire you build has a *Train it* panel. *Learn* takes three new lines at a time: your new moves are drawn and explained, and at each branch you're told which reply gets which answer. *Practise* then plays the opponent: either one line exactly, or the whole repertoire, where the opponent picks among the replies in your tree, leaning on the moves you're due to review. You play your moves from memory. Each of your moves has its own spaced-repetition schedule. Turn on *Surprise me* and about one line in three the opponent steps off your preparation with a popular master move: the trainer shows how often masters play it, suggests an answer in the style of your repertoire, and lets you add it to your tree. At the end of every line, *Where it goes next* plays the next eight moves (master games first, then the engine) with a note on each and where the position stands.

**Opening quiz.** You see a position, name the opening (your repertoire, the library lines, all mainstream openings, or exact variations), then play the next theory move.

**Training programs.** Four regimens of 4–8 weeks: all-round, tactics bootcamp, repertoire builder and positional mastery. You choose days per week and minutes per day.

- Regular days mix warm-up puzzles, new material (lessons, lines, classics) and practice (quizzes, games).
- The last day of each week is a review day that interleaves everything so far.
- Checkpoints at week 4 and at the end measure progress against your starting point.
- Blocks tick themselves off as you finish them.

**Courses.** Ten courses, each a path through one skill with engine-checked lessons, trainers and themed puzzle sets from real games:

- Checkmate patterns: back rank, smothered (and Philidor's legacy), Anastasia, Arabian, Boden, epaulette and Légal, then puzzles for each pattern.
- Attacking the king: when the Greek gift works, Lasker's double-bishop sacrifice, opposite-side castling.
- Defence: ask what your opponent wants, prophylaxis, and the threat spotter (show the threat in a master-game position, then stop it).
- Calculation and visualization: checks & captures (find every forcing move), visualize the line (moves are read out while the board stays still), board vision.
- Blindfold chess: a five-step path from board vision to full blindfold games.
- Pawn structures I and II, including the Stonewall, Modern Benoni, Maróczy bind and the Carlsbad from Black's side, with links to master games from each position.
- Opening traps: thirteen classic traps to spring and to avoid.
- Guess the master's move: play through a top game as the winner, with points for exact matches and engine-graded partial credit.
- Endgame technique and practical endgames.

**Endgame course.** Ten technique lessons and 26 drills against a full-strength engine that defends (or attacks) as well as it can:

- Basic mates: queen, rook, two bishops, and bishop and knight (the final net, getting out of the wrong corner, and the whole mate from the centre). Mate before the 50-move rule.
- King and pawn: the rule of the square, Réti's study, key squares and the opposition.
- Unbalanced pawns: the outside passed pawn, the breakthrough, the protected passer, and healthy against crippled majorities (the Exchange Ruy Lopez ending).
- Queen against a pawn on the seventh (the staircase win, and the stalemate defence with bishop and rook pawns), and fortresses with rook pawns and the wrong bishop.
- Rook endings: Lucena and Philidor; rook against pawn, the Vancura defence, four against three on one side, and the rook behind the passed pawn.
- Minor pieces: the right bishop with a rook pawn, the opposite-coloured bishop fortress, rook against bishop and rook against knight, and pawn races where the first queen wins the second.

Drills you pass come back on a spaced-repetition schedule, in Today's session and on the course page. A drill is passed by reaching its goal: checkmate, promoting safely, or holding the draw for a set number of moves. If a move throws the result away, the engine confirms it with a deeper search, then offers a takeback and a better move. Every position and claim is checked with `scripts/validate-endgames.ts`.

**Opening explorer.** What masters play in each position: 85,137 over-the-board games (classical, rapid and blitz events) with both players rated 2300+, from the Lichess broadcast database (CC0), stored on the device. For each move it shows the number of games, White wins, draws and Black wins, and the average rating, plus the strongest games that reached the position, which you can play through. It is also a *Masters* tab on the analysis board and a *Master games* button on every opening. To rebuild it, run `scripts/fetch-broadcasts.sh <months> | node scripts/build-explorer.mjs`.

**Insights.** A dashboard built from your games, puzzles and training:

- Your accuracy trend, and accuracy by phase.
- Inaccuracies, mistakes and blunders per 40 moves.
- Results as White and Black, and your score and accuracy per opening.
- Time management in timed games: think time per phase, and how many of your errors came when you were short of time.
- Puzzle rating over time, and your strongest and weakest puzzle themes.
- An activity calendar.
- Recommendations that link to the right trainer.

**Weekly report.** Days trained, games, accuracy, puzzles and study for each week compared with the week before, with highlights and what to focus on next.

**Themes.** Ten board colours and eleven piece sets.

**Board vision.** Timed drills: find a named square on a board without coordinates, name a highlighted square, light or dark square, knight-route distances, and same-diagonal checks.

**Your own repertoires.** Build an opening tree move by move with the coach: at your moves it shows master statistics, the engine's top three moves and a suggested move, and warns about dubious or rarely successful choices; at the opponent's moves it shows the replies masters play and which you have prepared. A coach check lists gaps, and the coach can extend the tree to a chosen move number. Start empty or from a library opening, add your own notes, then learn and drill the lines with spaced repetition or play them against a bot.

**Scout an opponent.** Download a player's recent Lichess or Chess.com games: their score as White and Black, how they lose, their first moves and replies, openings with scores, notes on where to steer, and their opening tree on a board. Then practise against a bot, matched to their rating, that plays their moves as often as they chose them.

**Opening library.** 14 openings with 58 annotated lines for both colours: Ruy Lopez, Italian, Queen's Gambit, London, Catalan, English, Najdorf, Dragon, French, Caro-Kann, King's Indian, Nimzo-Indian, Grünfeld and Slav. Each one comes with its main ideas for both sides, typical structures, middlegame plans and traps. Every line has been checked move by move with Stockfish.

- **Learn** walks you through a line with commentary on each move.
- **Drill** makes you recall it. Missed moves are flagged and come back sooner.
- **Play it** starts a game where the bot follows theory from that opening until it runs out. If you leave the book, the coach tells you what theory recommends.

**Games and analysis.** Import games from PGN (paste or file), Lichess or Chess.com — or link your usernames in Settings and new games sync automatically when the app opens. The coach review grades every move, works out accuracy per side and per phase, finds the key moments and writes a short summary. Critical verdicts are re-checked with a deeper search before they are shown. You can explore variations and get a coach comment on any move you try. After a review, *Retry your mistakes* replays each position where you went wrong. On a phone, previous/next buttons sit in the right-thumb zone.

**Why it works.** After you solve a lesson task, a puzzle, a review-deck position or a retry — or when the answer is shown — the coach plays out the follow-up on a small board: the opponent's best defence, a note on every move, what the move threatens and what it wins. It also shows the tempting reply that loses ("if they take the bait") and why the moves you tried, and the next-best alternative, are worse. The same panel explains the better move after a failed endgame drill, the master's move in Guess the move, the defence in the threat spotter and the answer in Visualize the line.

**Your games become lessons.** After a review, each of your mistakes becomes a "find the better move" position in your review deck. You can save any position from the analysis board, or play on from it against the bot.

**Spaced repetition.** Opening lines and positions from your own games are scheduled with an SM-2-style algorithm, and the Train tab shows what is due.

**Strategy lessons.** 12 interactive strategy lessons (plus the seven endgame lessons), each with tasks checked by the engine: the isolated queen's pawn, the minority attack, hanging pawns, pawn chains, the hedgehog, opposite-side castling, knight against a bad bishop, outposts, open files, prophylaxis, calculation and the Lucena and Philidor positions.

**Training plans.** Seven tracks (positional foundations, answering 1.e4, answering 1.d4, 1.e4 or 1.d4 for White, attack and calculation, endgames). The Today screen builds a daily session from your due reviews, unreviewed games, your current track and the weaknesses found in your games.

**Position report.** For any position the coach names the structure (IQP, Carlsbad, French chain, Maróczy, hedgehog and more) and gives plans for your side. It also points out open files, outposts, weak pawns, bad bishops, king safety and your least active piece.

Your data stays in the browser's IndexedDB on your device. Settings has backup export and restore.

## Install on iPhone

1. Open the deployed site in Safari.
2. Tap Share, then **Add to Home Screen**.
3. Open it once while online so the service worker can cache everything (about 8 MB, most of it the engine).

After that it works offline. Importing from Lichess or Chess.com is the only feature that needs a connection.

## Deploying

The build output in `dist/` is a static site that works at a domain root or under a sub-path.

### GitHub Pages (included)

`.github/workflows/pages.yml` builds and publishes the default branch. One-time setup: in the repository, go to **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**, then re-run the workflow. The site appears at `https://<user>.github.io/<repo>/`.

### Cloudflare Workers (static assets)

`wrangler.jsonc` is ready to use:

```bash
npm run build
```

```bash
npx wrangler deploy
```

This needs an API token with *Workers Scripts: Edit* permission.

## Development

```bash
npm install
```

```bash
npm run dev
```

`npm install` copies the Stockfish files into `public/engine/` (see `scripts/copy-engine.mjs`).

Other useful commands:

```bash
npm test
```

```bash
npm run build
```

```bash
npx tsx scripts/validate-content.ts --engine --depth 13
```

The last one replays every opening line and lesson position and flags any move that loses more than 0.9 pawns at the given depth.

```bash
npx tsx scripts/validate-endgames.ts 3000
```

This checks that every endgame drill and lesson position is legal and that the engine's verdict matches the goal (win, draw or mate), searching each position for the given number of milliseconds.

## How the coach works

- `src/lib/engine/stockfish.ts` is a UCI driver for Stockfish WASM in a Web Worker: the multi-threaded build when the page is cross-origin isolated (the service worker in `src/sw.ts` adds the headers), otherwise the single-threaded one. It queues jobs, can cancel them, and caches results.
- `src/lib/coach/board.ts` holds attack maps and static exchange evaluation.
- `src/lib/coach/tactics.ts` detects forks, pins, skewers, discovered attacks, hanging pieces and sacrifices, and measures what an engine line wins.
- `src/lib/coach/structure.ts` works out pawn structure, outposts, files, king safety and piece activity, and stores a plan library per structure.
- `src/lib/coach/explain.ts` classifies moves using the lichess win-probability model and turns everything into coach language.
- `src/lib/coach/review.ts` runs full-game reviews, with a deeper verification pass on critical moments.

## Licences

- Stockfish.js is GPLv3.
- The cburnett chess pieces are GPLv2+. Other piece sets come from the Lichess collection: Merida (GPLv2+, Armando Hernandez Marroquin), Chessnut (Apache 2.0, Alexis Luengas), Celtic, Spatial and Fantasy (MIT, Maurizio Monge), Bold/mpchess (GPLv3+, Maxime Chupin), Papercut (CC BY 4.0, Nikolay Anzarov), Totoy (CC BY 4.0, Kosal Sen), Kiwen (CC BY 4.0, neverRare) and Pixel/rhosgfx (CC0, RhosGFX).
- Chess960 and Fog of War rules use [chessops](https://github.com/niklasf/chessops) (GPL-3.0-or-later).
- Opening names come from the [lichess chess-openings](https://github.com/lichess-org/chess-openings) dataset (CC0).
- Puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
- Opening explorer statistics come from the [Lichess broadcast database](https://database.lichess.org/#broadcasts) (CC0).

Because it bundles GPL components, the app as distributed is GPL-3.0-or-later.
