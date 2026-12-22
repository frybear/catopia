# Catopia

Collect cute cats, solve puzzles, and make a cozy home for your cats.

Built with [Svelte 5](https://svelte.dev), TypeScript and [Vite](https://vite.dev), and published to GitHub Pages.

## Development

```bash
npm install
npm run dev      # local dev server with hot reload
npm test         # unit tests (Vitest)
npm run check    # type check
npm run build    # production build into dist/
```

## Layout

- `src/assets/cat/`: cat art. `cat-idle.svg`, `cat-walk.svg` and `cat-sleep.svg` are self-animating sprites (CSS frame animation inside each SVG, transparent background); `doodle-cat.svg` is the original still drawing.
- `src/lib/look.ts`: cat looks (coat color, tabby or solid, size, and a rare derpy face). `src/lib/sprites.ts` recolors the sprites for each look by swapping their colors, so new coats need no new art.
- `src/lib/cat.ts`: cat behavior (idle → walk / sleep cycle, pokes).
- `src/lib/CatSprite.svelte`: draws a cat for its current activity, anchored at its paws.
- `src/lib/save.ts`: save data in `localStorage`, plus export/import codes (`CATOPIA1:…`) for moving progress between devices.
- `src/games/minesweeper/`: Minesweeper. `logic.ts` has the rules (no UI, unit tested); `solver.ts` checks that a board can be finished without guessing, for no-guess boards; `Minesweeper.svelte` is the screen. Best times are saved in `bestTimes`, keyed like `minesweeper:easy`, so other puzzles can use the same list.
- `src/games/trivia/`: cat trivia. `questions.ts` is the question bank (well-established facts only); `logic.ts` picks 10-question rounds. The best score is saved in `highScores.trivia`.
- `src/games/starbattle/`: Star Battle. `logic.ts` generates puzzles (random stars, regions grown around them, then borders moved until the puzzle has one solution and needs the asked techniques) and checks the rules; `grade.ts` solves step by step with human techniques to grade a puzzle Easy, Medium or Hard; `hints.ts` finds and explains the easiest next step; `StarBattle.svelte` is the screen. Best times are saved as `starbattle:<size>:<difficulty>`, only for puzzles solved without hints.
- `src/games/sudoku/`: sudoku with Classic, Thermo, Renban, German whisper, Kropki, XV, Killer and Mixed variants, each Easy, Medium or Hard. `solver.ts` is a candidate-bitmask solver that understands every rule; `grade.ts` solves step by step with human techniques (singles; then pairs, triples, pointing; then X-wings, swordfish and short what-ifs) to grade a puzzle; `generator.ts` fills a random grid, adds constraints that fit it, then removes givens while the puzzle stays solvable at the asked grade; `mistakes.ts` finds clashes to show in red; `hints.ts` finds the easiest next step from the player's position and explains it; `Sudoku.svelte` is the screen. Best times are saved as `sudoku:<variant>:<difficulty>`, only for puzzles solved without hints.
- `src/games/wordpounce/`: Word Pounce, a word-grid game: chain touching letters into words against a 3-minute clock. `logic.ts` has the word-list trie, board generator and solver; `WordPounce.svelte` is the screen. `words.txt` is built by `node scripts/build-words.mjs` (from the SCOWL lists in `wordlist-english`, minus rude words from `naughty-words`) and loaded only when the game opens. High scores are saved as `wordpounce:<size>`.
- `src/games/zoomies/`: Zoomies, an arrow-clearing game: tap an arrow to send it off the board the way it points, unless another arrow is in front of it (that costs a heart). `logic.ts` builds boards backwards so they can always be cleared, and grades them by how many rounds it takes to clear the board if every free arrow goes at once (the longest chain of arrows waiting on each other); while building, it steers each arrow toward longer or shorter chains. Eight sizes, 6×6 to 30×30. Heads are drawn from empty cells, then a fill pass grows arrows' tails into pockets no new head could reach (safe as long as no later arrow's path crosses the cell). Big boards keep a minimum square size and scroll; press and hold an arrow to preview its path and what's in the way (a quick tap, on release, sends it). `zoomiesHint` points out a free arrow, preferring one that frees others. `Zoomies.svelte` draws and animates them. Best times are saved as `zoomies:<size>:<difficulty>`, only for boards cleared without hints.
- `src/games/pointers/`: Pointers, an arrow logic puzzle: put an arrow in every square around a grid of numbers so each number counts the arrows pointing at it. `logic.ts` has the generator, a search solver, and `logicSolve`, which grades by the reasoning a puzzle needs (1: counting rules; 2: trying one arrow and seeing the counts break; 3: trying one and following up with tier-2 reasoning). Arrows are given only where that reasoning gets stuck. `hints.ts` explains the next step: a wrong arrow and the number it overfills, an arrow whose other directions numbers rule out, directions ruled out (kept as faint marks), or a "suppose it pointed…" trial. `Pointers.svelte` is the screen. Best times: `pointers:<size>:<difficulty>`.
- `src/games/pawtrail/`: Paw Trail, an arrow path puzzle: lead the cat from square 1 to the fish through every square once, each step going any distance along the current square's arrow. `logic.ts` makes a random trail, then shows numbers where `grade.ts` gets stuck, until it can solve it at the asked-for tier (1: squares with only one way out or in, with numbers carried along runs; 2: trying a link and seeing it break within a few steps; 3: the same, followed all the way). 4×4 is never Hard. `hints.ts` explains the next link (what rules out each other square, or a "suppose it went…" trial, shortest chain first); links it rules out are drawn crossed out until their square is linked. `PawTrail.svelte` is the screen (tap or drag to link; runs get numbered or tinted). Best times: `pawtrail:<size>:<difficulty>`.
- `src/lib/puzzles.ts`: makes Sudoku, Star Battle, Zoomies, Pointers and Paw Trail puzzles in a background worker (`puzzle.worker.ts`), one ahead of time, so the page never freezes.
- `src/App.svelte`: the app shell and the test room.

## Deployment

`.github/workflows/deploy.yml` builds, tests and deploys to GitHub Pages on every push to `main`.
In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

## Credits

- Word Pounce's word list comes from [SCOWL](http://wordlist.aspell.net/), copyright Kevin Atkinson and others (see `src/games/wordpounce/WORDS-LICENSE.txt`).
- Rude words are filtered out using the [List of Dirty, Naughty, Obscene, and Otherwise Bad Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) (CC BY 4.0), via the `naughty-words` package.
