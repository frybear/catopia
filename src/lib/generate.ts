// What a puzzle request asks for, and the plain (same-thread) way to make it.
// puzzles.ts runs this in a worker so the page stays responsive.

import * as starbattle from '../games/starbattle/logic';
import { generateSudoku } from '../games/sudoku/generator';
import type { SudokuPuzzle, Variant } from '../games/sudoku/types';
import * as zoomies from '../games/zoomies/logic';
import * as pointers from '../games/pointers/logic';
import * as pawtrail from '../games/pawtrail/logic';

type Difficulty = 'easy' | 'medium' | 'hard';

export type PuzzleRequest =
  | { game: 'sudoku'; variant: Variant; difficulty: Difficulty }
  | { game: 'starbattle'; level: starbattle.Level; difficulty: Difficulty }
  | { game: 'zoomies'; level: zoomies.Level; difficulty: Difficulty }
  | { game: 'pointers'; level: pointers.Level; difficulty: Difficulty }
  | { game: 'pawtrail'; level: pawtrail.Level; difficulty: Difficulty };

interface Puzzles {
  sudoku: SudokuPuzzle;
  starbattle: starbattle.Puzzle;
  zoomies: zoomies.Board;
  pointers: pointers.Puzzle;
  pawtrail: pawtrail.Puzzle;
}

export type PuzzleFor<R extends PuzzleRequest> = Puzzles[R['game']];

export function generate<R extends PuzzleRequest>(req: R): PuzzleFor<R> {
  const r = req as PuzzleRequest;
  switch (r.game) {
    case 'sudoku':
      return generateSudoku(r.variant, r.difficulty) as PuzzleFor<R>;
    case 'starbattle':
      return starbattle.generatePuzzle(r.level, r.difficulty) as PuzzleFor<R>;
    case 'zoomies':
      return zoomies.generate(r.level, r.difficulty) as PuzzleFor<R>;
    case 'pointers':
      return pointers.generate(r.level, r.difficulty) as PuzzleFor<R>;
    case 'pawtrail':
      return pawtrail.generate(r.level, r.difficulty) as PuzzleFor<R>;
  }
}
