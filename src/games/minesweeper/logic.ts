// Minesweeper rules, with no UI. The board is mutated in place.

import { gridNeighbors, isSolvableWithoutGuessing } from './solver';

export type Difficulty = 'easy' | 'medium' | 'hard';

export const DIFFICULTIES: Record<Difficulty, { label: string; rows: number; cols: number; mines: number }> = {
  easy: { label: 'Easy', rows: 9, cols: 9, mines: 10 },
  medium: { label: 'Medium', rows: 16, cols: 16, mines: 40 },
  hard: { label: 'Hard', rows: 16, cols: 30, mines: 99 },
};

export type CellState = 'hidden' | 'revealed' | 'flagged';

export interface Cell {
  mine: boolean;
  /** Mines in the 8 cells around this one. */
  adjacent: number;
  state: CellState;
}

export type Status = 'ready' | 'playing' | 'won' | 'lost';

export interface Board {
  rows: number;
  cols: number;
  mines: number;
  cells: Cell[];
  status: Status;
  /** The mine that was clicked, when lost. */
  exploded: number | null;
  /** Make a board that can be solved from the first click without guessing. */
  noGuess: boolean;
}

export function createBoard(rows: number, cols: number, mines: number, noGuess = false): Board {
  if (mines >= rows * cols) throw new Error('Too many mines for the board');
  return {
    rows,
    cols,
    mines,
    cells: Array.from({ length: rows * cols }, () => ({ mine: false, adjacent: 0, state: 'hidden' })),
    status: 'ready',
    exploded: null,
    noGuess,
  };
}

export function neighbors(board: Board, index: number): number[] {
  return gridNeighbors(board.rows, board.cols, index);
}

/**
 * Places mines anywhere except the first-clicked cell and, when there is room,
 * its neighbors, so the first click always opens an area.
 */
export function placeMines(board: Board, safeIndex: number, rng: () => number = Math.random): void {
  const around = new Set([safeIndex, ...neighbors(board, safeIndex)]);
  const total = board.rows * board.cols;
  const keepClear = total - around.size >= board.mines ? around : new Set([safeIndex]);
  const spots: number[] = [];
  for (let i = 0; i < total; i++) {
    board.cells[i].mine = false;
    if (!keepClear.has(i)) spots.push(i);
  }
  // Partial Fisher–Yates shuffle: the first `mines` spots get mines.
  for (let i = 0; i < board.mines; i++) {
    const j = i + Math.floor(rng() * (spots.length - i));
    [spots[i], spots[j]] = [spots[j], spots[i]];
    board.cells[spots[i]].mine = true;
  }
  for (let i = 0; i < total; i++) {
    board.cells[i].adjacent = neighbors(board, i).filter((n) => board.cells[n].mine).length;
  }
}

/** Most boards tried before settling for a random one. Hard needs about 40 on average. */
const MAX_NO_GUESS_TRIES = 3000;

/**
 * Places mines so the board can be solved from `safeIndex` by logic alone,
 * trying random boards until one passes. Returns false if none was found in
 * time, leaving the last (random) board in place.
 */
export function placeMinesNoGuess(board: Board, safeIndex: number, rng: () => number = Math.random): boolean {
  for (let t = 0; t < MAX_NO_GUESS_TRIES; t++) {
    placeMines(board, safeIndex, rng);
    const mines = board.cells.map((c) => c.mine);
    if (isSolvableWithoutGuessing(mines, board.rows, board.cols, safeIndex)) return true;
  }
  return false;
}

export function flagCount(board: Board): number {
  return board.cells.filter((c) => c.state === 'flagged').length;
}

function isOver(board: Board): boolean {
  return board.status === 'won' || board.status === 'lost';
}

function checkWin(board: Board): void {
  const unrevealedSafe = board.cells.some((c) => !c.mine && c.state !== 'revealed');
  if (unrevealedSafe) return;
  board.status = 'won';
  for (const cell of board.cells) if (cell.mine) cell.state = 'flagged';
}

function lose(board: Board, index: number): void {
  board.status = 'lost';
  board.exploded = index;
  for (const cell of board.cells) {
    if (cell.mine && cell.state === 'hidden') cell.state = 'revealed';
  }
}

/** Opens a cell; empty areas open outward. */
export function reveal(board: Board, index: number, rng: () => number = Math.random): void {
  if (isOver(board)) return;
  if (board.status === 'ready') {
    if (board.noGuess) placeMinesNoGuess(board, index, rng);
    else placeMines(board, index, rng);
    board.status = 'playing';
  }
  const start = board.cells[index];
  if (start.state !== 'hidden') return;
  if (start.mine) {
    start.state = 'revealed';
    lose(board, index);
    return;
  }
  const stack = [index];
  while (stack.length) {
    const i = stack.pop()!;
    const cell = board.cells[i];
    if (cell.state !== 'hidden' || cell.mine) continue;
    cell.state = 'revealed';
    if (cell.adjacent === 0) stack.push(...neighbors(board, i));
  }
  checkWin(board);
}

export function toggleFlag(board: Board, index: number): void {
  if (isOver(board)) return;
  const cell = board.cells[index];
  if (cell.state === 'hidden') cell.state = 'flagged';
  else if (cell.state === 'flagged') cell.state = 'hidden';
}

/**
 * On a revealed number with that many flags around it, opens all the other
 * cells around it. A wrong flag means this can hit a mine.
 */
export function chord(board: Board, index: number): void {
  if (board.status !== 'playing') return;
  const cell = board.cells[index];
  if (cell.state !== 'revealed' || cell.adjacent === 0) return;
  const around = neighbors(board, index);
  const flags = around.filter((n) => board.cells[n].state === 'flagged').length;
  if (flags !== cell.adjacent) return;
  for (const n of around) {
    if (board.cells[n].state === 'hidden') reveal(board, n);
    if (board.status !== 'playing') return;
  }
}
