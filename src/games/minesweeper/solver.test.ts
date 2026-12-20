import { describe, expect, it } from 'vitest';
import { createBoard, placeMines, placeMinesNoGuess, reveal, neighbors } from './logic';
import { isSolvableWithoutGuessing } from './solver';

/** '*' is a mine; returns the mine list and the board size. */
function picture(rows: string[]) {
  const mines = rows.join('').split('').map((ch) => ch === '*');
  return { mines, rows: rows.length, cols: rows[0].length };
}

const solvable = (rows: string[], start: number) => {
  const p = picture(rows);
  return isSolvableWithoutGuessing(p.mines, p.rows, p.cols, start);
};

describe('no-guess solver', () => {
  it('solves a board that opens up completely', () => {
    expect(solvable(['....', '....', '...*'], 0)).toBe(true);
  });

  it('gives up on a true 50/50', () => {
    // Both bottom cells touch the same two 1s, so nothing tells them apart.
    expect(solvable(['..', '..', '*.'], 0)).toBe(false);
  });

  it('uses pairs of numbers (a 1-2-1 along a wall)', () => {
    // Opening the top area leaves 1-2-1 over the bottom row: only pairs reasoning sees the two mines.
    expect(solvable(['.....', '.....', '*.*..'], 0)).toBe(true);
  });

  it('never opens a mine on random boards (it throws if it does)', () => {
    for (let t = 0; t < 400; t++) {
      const board = createBoard(16, 16, 40);
      const start = Math.floor(Math.random() * 256);
      placeMines(board, start);
      expect(() => isSolvableWithoutGuessing(board.cells.map((c) => c.mine), 16, 16, start)).not.toThrow();
    }
  });
});

describe('no-guess boards', () => {
  it('can always be finished without guessing, on every size', () => {
    for (const [rows, cols, mines] of [[9, 9, 10], [16, 16, 40], [16, 30, 99]]) {
      for (let t = 0; t < 10; t++) {
        const board = createBoard(rows, cols, mines, true);
        const start = Math.floor(Math.random() * rows * cols);
        expect(placeMinesNoGuess(board, start)).toBe(true);
        expect(board.cells.filter((c) => c.mine)).toHaveLength(mines);
        for (const i of [start, ...neighbors(board, start)]) expect(board.cells[i].mine).toBe(false);
        expect(isSolvableWithoutGuessing(board.cells.map((c) => c.mine), rows, cols, start)).toBe(true);
      }
    }
  });

  it('are used for the first click when the board asks for them', () => {
    const board = createBoard(16, 30, 99, true);
    reveal(board, 200);
    expect(isSolvableWithoutGuessing(board.cells.map((c) => c.mine), 16, 30, 200)).toBe(true);
  });
});
