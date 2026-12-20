import { describe, expect, it } from 'vitest';
import { constraintsFor, generateSudoku } from './generator';
import { gradeSudoku, logicSolve } from './grade';
import { countSolutions, killerCombos, randomGrid, satisfies, solveSudoku } from './solver';
import { box, col, row, type Constraint, type Variant } from './types';

const VARIANTS: Variant[] = ['classic', 'thermo', 'renban', 'whisper', 'kropki', 'xv', 'killer', 'mixed'];

function validGrid(g: number[]): boolean {
  for (let k = 0; k < 9; k++) {
    for (const key of [row, col, box]) {
      const ds = [...Array(81).keys()].filter((i) => key(i) === k).map((i) => g[i]);
      if (new Set(ds).size !== 9) return false;
    }
  }
  return g.every((d) => d >= 1 && d <= 9);
}

describe('sudoku solver', () => {
  it('solves a classic puzzle', () => {
    const puzzle = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
    const sols = solveSudoku(puzzle.split('').map(Number), [], { limit: 2 });
    expect(sols).toHaveLength(1);
    expect(sols[0].join('')).toBe('534678912672195348198342567859761423426853791713924856961537284287419635345286179');
  });

  it('makes valid random grids', () => {
    for (let t = 0; t < 20; t++) expect(validGrid(randomGrid())).toBe(true);
  });

  it('checks each rule exactly', () => {
    const g = new Array(81).fill(0);
    [1, 3, 7].forEach((d, k) => (g[k] = d));
    expect(satisfies({ type: 'thermo', cells: [0, 1, 2] }, g)).toBe(true);
    expect(satisfies({ type: 'thermo', cells: [2, 1, 0] }, g)).toBe(false);
    expect(satisfies({ type: 'whisper', cells: [0, 2] }, g)).toBe(true); // 1 and 7
    expect(satisfies({ type: 'whisper', cells: [0, 1] }, g)).toBe(false); // 1 and 3
    [4, 6, 5].forEach((d, k) => (g[9 + k] = d));
    expect(satisfies({ type: 'renban', cells: [9, 10, 11] }, g)).toBe(true);
    expect(satisfies({ type: 'renban', cells: [0, 1, 2] }, g)).toBe(false);
    expect(satisfies({ type: 'kropki', a: 9, b: 11, color: 'white' }, g)).toBe(true); // 4, 5
    expect(satisfies({ type: 'kropki', a: 0, b: 9, color: 'black' }, g)).toBe(false); // 1, 4
    expect(satisfies({ type: 'xv', a: 0, b: 9, sum: 5 }, g)).toBe(true); // 1 + 4
    expect(satisfies({ type: 'xv', a: 1, b: 2, sum: 10 }, g)).toBe(true); // 3 + 7
    expect(satisfies({ type: 'killer', cells: [9, 10, 11], sum: 15 }, g)).toBe(true);
    expect(satisfies({ type: 'killer', cells: [9, 10], sum: 11 }, g)).toBe(false);
  });

  it('lists killer combinations', () => {
    expect(killerCombos(2, 3)).toHaveLength(1); // 1+2
    expect(killerCombos(2, 10)).toHaveLength(4); // 1+9 2+8 3+7 4+6
    expect(killerCombos(9, 45)).toHaveLength(1);
  });

  it("never rules out the real answer (every rule's narrowing is safe)", () => {
    // Constraints copied from a grid, plus some of its digits: the grid must stay a solution.
    for (let t = 0; t < 12; t++) {
      const p = generateSudoku(VARIANTS[t % VARIANTS.length]);
      const blank = new Set([...Array(81).keys()].sort(() => Math.random() - 0.5).slice(0, 25));
      const givens = p.solution.map((d, i) => (blank.has(i) ? 0 : d));
      const sols = solveSudoku(givens, p.constraints, { limit: 100000 });
      expect(sols.length).toBeLessThan(100000); // found them all
      expect(sols.some((s) => s.every((d, i) => d === p.solution[i]))).toBe(true);
    }
  });
});

describe('sudoku generator', () => {
  for (const variant of VARIANTS) {
    it(`makes ${variant} puzzles with exactly one solution`, () => {
      for (let t = 0; t < 3; t++) {
        const p = generateSudoku(variant, (['easy', 'medium', 'hard'] as const)[t]);
        expect(validGrid(p.solution)).toBe(true);
        expect(p.givens.every((d, i) => d === 0 || d === p.solution[i])).toBe(true);
        expect(p.constraints.every((c) => satisfies(c, p.solution))).toBe(true);
        expect(countSolutions(p.givens, p.constraints, 3)).toBe(1);
        if (variant === 'classic') expect(p.constraints).toHaveLength(0);
        else if (variant !== 'mixed') expect(p.constraints.every((c) => c.type === variant)).toBe(true);
        if (variant === 'killer') {
          // Cages cover every cell exactly once.
          const cells = p.constraints.flatMap((c) => (c as Extract<Constraint, { type: 'killer' }>).cells);
          expect(new Set(cells).size).toBe(81);
          expect(cells).toHaveLength(81);
        }
        // Lines never share cells.
        const lineCells = p.constraints.flatMap((c) => ('cells' in c && c.type !== 'killer' ? c.cells : []));
        expect(new Set(lineCells).size).toBe(lineCells.length);
      }
    });
  }
});

describe('sudoku grading', () => {
  it('only rules out digits that no solution needs', () => {
    // Random partial puzzles (often with many solutions): every digit the
    // logic solver fills in must match the grid they came from.
    for (let t = 0; t < 40; t++) {
      const solution = randomGrid();
      const variant = VARIANTS[t % VARIANTS.length];
      const constraints = constraintsFor(variant, solution, Math.random);
      const givens = solution.map((d) => (Math.random() < 0.3 ? d : 0));
      const r = logicSolve(givens, constraints, 3);
      expect(r.grid.every((d, i) => d === 0 || d === solution[i])).toBe(true);
    }
  });

  it('grades a puzzle of singles as easy', () => {
    const easy = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
    const givens = [...easy].map(Number);
    expect(gradeSudoku(givens, [])).toBe(1);
  });

  it('makes puzzles of the asked grade', () => {
    for (const variant of ['classic', 'killer', 'mixed'] as const) {
      for (const difficulty of ['easy', 'medium', 'hard'] as const) {
        const p = generateSudoku(variant, difficulty);
        expect(p.difficulty).toBe(difficulty);
        const want = { easy: 1, medium: 2, hard: 3 }[difficulty];
        expect(gradeSudoku(p.givens, p.constraints)).toBe(want);
        if (want > 1) expect(logicSolve(p.givens, p.constraints, (want - 1) as 1 | 2).solved).toBe(false);
        expect(logicSolve(p.givens, p.constraints, 3).grid).toEqual(p.solution);
      }
    }
  }, 60000);
});
