// Sudoku with variant constraints. Cells are numbered 0..80, row by row.

export type Constraint =
  /** Digits increase from the bulb (the first cell). */
  | { type: 'thermo'; cells: number[] }
  /** A set of different, consecutive digits, in any order. */
  | { type: 'renban'; cells: number[] }
  /** Neighbors along the line differ by at least 5. */
  | { type: 'whisper'; cells: number[] }
  /** White: the two digits are consecutive. Black: one is double the other. */
  | { type: 'kropki'; a: number; b: number; color: 'white' | 'black' }
  /** X: the two digits add up to 10. V: they add up to 5. */
  | { type: 'xv'; a: number; b: number; sum: 10 | 5 }
  /** Different digits that add up to `sum`. */
  | { type: 'killer'; cells: number[]; sum: number };

export type ConstraintType = Constraint['type'];

export type Variant = 'classic' | ConstraintType | 'mixed';

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface SudokuPuzzle {
  variant: Variant;
  /** The grade the puzzle actually got (it can come out easier than asked). */
  difficulty: Difficulty;
  /** Given digits (1-9), or 0 for an empty cell. */
  givens: number[];
  constraints: Constraint[];
  solution: number[];
}

export const row = (i: number) => Math.floor(i / 9);
export const col = (i: number) => i % 9;
export const box = (i: number) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3);
