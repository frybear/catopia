// What a puzzle request asks for, and the plain (same-thread) way to make it.
// puzzles.ts runs this in a worker so the page stays responsive.

import { generatePuzzle, type Difficulty, type Level, type Puzzle } from '../games/starbattle/logic';
import { generateSudoku } from '../games/sudoku/generator';
import type { SudokuPuzzle, Variant } from '../games/sudoku/types';

export type PuzzleRequest =
  | { game: 'sudoku'; variant: Variant; difficulty: Difficulty }
  | { game: 'starbattle'; level: Level; difficulty: Difficulty };

export type PuzzleFor<R extends PuzzleRequest> = R extends { game: 'sudoku' } ? SudokuPuzzle : Puzzle;

export function generate<R extends PuzzleRequest>(req: R): PuzzleFor<R> {
  const puzzle = req.game === 'sudoku' ? generateSudoku(req.variant, req.difficulty) : generatePuzzle(req.level, req.difficulty);
  return puzzle as PuzzleFor<R>;
}
