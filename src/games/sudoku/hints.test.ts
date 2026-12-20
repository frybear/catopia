import { describe, expect, it } from 'vitest';
import { generateSudoku } from './generator';
import { sudokuHint } from './hints';
import type { Variant } from './types';

const VARIANTS: Variant[] = ['classic', 'thermo', 'renban', 'whisper', 'kropki', 'xv', 'killer', 'mixed'];

/** Solves a puzzle by following hints only. Returns how many hints of each kind it took. */
function playByHints(variant: Variant, difficulty: 'easy' | 'medium' | 'hard') {
  const p = generateSudoku(variant, difficulty);
  const grid = [...p.givens];
  const known = new Array(81).fill(0);
  const kinds: Record<string, number> = {};
  for (let step = 0; step < 2000 && grid.some((d) => !d); step++) {
    const h = sudokuHint(p, grid, known);
    kinds[h.kind] = (kinds[h.kind] ?? 0) + 1;
    expect(h.text.length).toBeGreaterThan(10);
    if (h.place) {
      expect(h.place.digit).toBe(p.solution[h.place.cell]);
      grid[h.place.cell] = h.place.digit;
    } else if (h.removals) {
      expect(h.removals.length).toBeGreaterThan(0);
      for (const [i, m] of h.removals) {
        // Never rules out the right digit.
        expect(m & (1 << (p.solution[i] - 1))).toBe(0);
        known[i] |= m;
      }
    }
  }
  expect(grid).toEqual(p.solution);
  return kinds;
}

describe('sudoku hints', () => {
  for (const variant of VARIANTS) {
    it(`walk a ${variant} puzzle to the end without wrong steps`, () => {
      for (const d of ['easy', 'hard'] as const) {
        const kinds = playByHints(variant, d);
        expect(kinds.reveal ?? 0).toBe(0);
        expect(kinds.wrong ?? 0).toBe(0);
      }
    }, 30000);
  }

  it('points out a wrong digit before anything else', () => {
    const p = generateSudoku('classic', 'easy');
    const grid = [...p.givens];
    const i = grid.findIndex((d) => !d);
    grid[i] = (p.solution[i] % 9) + 1;
    const h = sudokuHint(p, grid, new Array(81).fill(0));
    expect(h.kind).toBe('wrong');
    expect(h.targets).toEqual([i]);
  });
});
