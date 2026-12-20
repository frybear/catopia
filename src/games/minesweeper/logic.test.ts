import { describe, expect, it } from 'vitest';
import { chord, createBoard, flagCount, neighbors, placeMines, reveal, toggleFlag, type Board } from './logic';

/** Builds a board from a picture: '*' is a mine, '.' is empty. */
function fromPicture(rows: string[]): Board {
  const board = createBoard(rows.length, rows[0].length, rows.join('').split('*').length - 1);
  rows.join('').split('').forEach((ch, i) => (board.cells[i].mine = ch === '*'));
  board.cells.forEach((c, i) => (c.adjacent = neighbors(board, i).filter((n) => board.cells[n].mine).length));
  board.status = 'playing';
  return board;
}

const shown = (b: Board) => b.cells.map((c) => (c.state === 'revealed' ? 'o' : c.state === 'flagged' ? 'F' : '#'));

describe('minesweeper', () => {
  it('never puts a mine on or next to the first click', () => {
    for (let t = 0; t < 200; t++) {
      const board = createBoard(9, 9, 10);
      const first = Math.floor(Math.random() * 81);
      reveal(board, first);
      expect(board.cells.filter((c) => c.mine)).toHaveLength(10);
      for (const i of [first, ...neighbors(board, first)]) expect(board.cells[i].mine).toBe(false);
      expect(board.status === 'playing' || board.status === 'won').toBe(true);
    }
  });

  it('still keeps the first click safe when the board is nearly all mines', () => {
    const board = createBoard(3, 3, 8);
    placeMines(board, 4);
    expect(board.cells[4].mine).toBe(false);
    expect(board.cells.filter((c) => c.mine)).toHaveLength(8);
  });

  it('opens empty areas outward and stops at numbers', () => {
    const board = fromPicture([
      '...*',
      '....',
      '....',
    ]);
    reveal(board, 8); // bottom-left
    // Winning flags the remaining mine.
    expect(shown(board).join('')).toBe('oooF' + 'oooo' + 'oooo');
    expect(board.status).toBe('won');
  });

  it('loses on a mine and shows the other mines', () => {
    const board = fromPicture(['*..', '...', '..*']);
    reveal(board, 0);
    expect(board.status).toBe('lost');
    expect(board.exploded).toBe(0);
    expect(board.cells[8].state).toBe('revealed');
  });

  it('flags and unflags, and flagged cells do not open', () => {
    const board = fromPicture(['*..', '...', '...']);
    toggleFlag(board, 0);
    expect(flagCount(board)).toBe(1);
    reveal(board, 0);
    expect(board.status).toBe('playing');
    toggleFlag(board, 0);
    expect(board.cells[0].state).toBe('hidden');
  });

  it('chords: a number with enough flags opens its other neighbors', () => {
    const board = fromPicture([
      '*..',
      '...',
      '*..',
    ]);
    reveal(board, 3); // middle-left: touches 2 mines
    expect(board.cells[3].adjacent).toBe(2);
    chord(board, 3); // not enough flags yet: nothing happens
    expect(board.cells[4].state).toBe('hidden');
    toggleFlag(board, 0);
    toggleFlag(board, 6);
    chord(board, 3);
    for (const i of [1, 4, 7]) expect(board.cells[i].state).toBe('revealed');
    expect(board.status).toBe('playing');
  });

  it('chording with a wrong flag hits the mine', () => {
    const board = fromPicture(['*..', '...', '...']);
    reveal(board, 4);
    toggleFlag(board, 1); // wrong: the mine is at 0
    chord(board, 4);
    expect(board.status).toBe('lost');
  });

  it('wins by opening every safe cell, flagging the mines', () => {
    const board = fromPicture(['*.', '..']);
    reveal(board, 1);
    reveal(board, 2);
    reveal(board, 3);
    expect(board.status).toBe('won');
    expect(board.cells[0].state).toBe('flagged');
  });
});
