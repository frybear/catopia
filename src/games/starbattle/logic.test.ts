import { describe, expect, it } from 'vitest';
import { gradeStarBattle, logicSolve } from './grade';
import {
  DIFFICULTIES,
  LEVELS,
  countSolutions,
  findMistakes,
  generatePuzzle,
  isSolved,
  randomStars,
  regionsAround,
  solve,
  type Difficulty,
  type Level,
  type Mark,
  type Puzzle,
} from './logic';

const toMarks = (stars: boolean[]): Mark[] => stars.map((s) => (s ? 'star' : 'empty'));

function connected(size: number, regions: number[], g: number): boolean {
  const cells = regions.flatMap((x, i) => (x === g ? [i] : []));
  const seen = new Set([cells[0]]);
  const stack = [cells[0]];
  while (stack.length) {
    const i = stack.pop()!;
    const r = Math.floor(i / size), c = i % size;
    for (const n of [r > 0 ? i - size : -1, r < size - 1 ? i + size : -1, c > 0 ? i - 1 : -1, c < size - 1 ? i + 1 : -1]) {
      if (n >= 0 && regions[n] === g && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen.size === cells.length;
}

describe('star battle generator', () => {
  for (const level of Object.keys(LEVELS) as Level[]) {
    it(`makes ${level} puzzles of each grade with one solution and connected regions`, () => {
      for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[]) {
        for (let t = 0; t < (level === 'large' ? 1 : 3); t++) {
          const p = generatePuzzle(level, difficulty);
          expect(p.size).toBe(LEVELS[level].size);
          expect(new Set(p.regions)).toEqual(new Set([...Array(p.size).keys()]));
          for (let g = 0; g < p.size; g++) expect(connected(p.size, p.regions, g)).toBe(true);
          expect(isSolved(p, toMarks(p.solution))).toBe(true);
          expect(countSolutions(p.size, p.stars, p.regions, 3)).toBe(1);
          // The grade is real, and the logic solve finds the same stars.
          const tier = gradeStarBattle(p.size, p.stars, p.regions);
          const want = ({ easy: 1, medium: 2, hard: 3 } as const)[p.difficulty];
          expect(tier).toBe(want);
          if (want > 1) expect(logicSolve(p.size, p.stars, p.regions, (want - 1) as 1 | 2).solved).toBe(false);
          expect(logicSolve(p.size, p.stars, p.regions).stars).toEqual(p.solution);
        }
      }
    }, 60000);
  }

  it('grading only rules out cells that no solution needs', () => {
    // Random layouts, often with many solutions: every star the logic solver
    // finds must be one of the stars the regions were built around.
    for (let t = 0; t < 60; t++) {
      const [size, k] = t % 2 ? [8, 1] : [10, 2];
      const stars = randomStars(size, k, Math.random)!;
      const regions = regionsAround(size, k, stars, Math.random);
      if (!regions) continue;
      const r = logicSolve(size, k, regions, 3);
      expect(r.stars.every((s, i) => !s || stars[i])).toBe(true);
    }
  });

  it('the solver finds the layout regions were built around', () => {
    for (let t = 0; t < 30; t++) {
      const stars = randomStars(10, 2, Math.random)!;
      const regions = regionsAround(10, 2, stars, Math.random);
      if (!regions) continue;
      const ours = Array.from({ length: 10 }, (_, r) =>
        stars.slice(r * 10, r * 10 + 10).reduce((m, s, c) => (s ? m | (1 << c) : m), 0),
      );
      const sols = solve(10, 2, regions, 100000);
      if (sols.length === 100000) continue; // too many to list them all
      expect(sols.some((s) => s.every((m, r) => m === ours[r]))).toBe(true);
    }
  });
});

describe('star battle rules', () => {
  // A 4x4 one-star puzzle; each row of the picture is a row of region numbers.
  const puzzle: Puzzle = {
    size: 4,
    stars: 1,
    regions: [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3],
    solution: [],
    difficulty: 'easy',
  };

  it('flags stars that touch, even diagonally', () => {
    const marks: Mark[] = new Array(16).fill('empty');
    marks[0] = 'star';
    marks[5] = 'star';
    expect([...findMistakes(puzzle, marks)].sort()).toEqual([0, 5]);
  });

  it('flags too many stars in a row, column or region', () => {
    const marks: Mark[] = new Array(16).fill('empty');
    marks[0] = 'star';
    marks[2] = 'star'; // same row, not touching
    expect([...findMistakes(puzzle, marks)].sort()).toEqual([0, 2]);
  });

  it('is only solved when every row, column and region is complete', () => {
    const marks: Mark[] = new Array(16).fill('empty');
    // 1 star per row/column/region, none touching: (0,1) (1,3) (2,0) (3,2).
    for (const i of [1, 7, 8, 14]) marks[i] = 'star';
    expect(isSolved(puzzle, marks)).toBe(true);
    marks[14] = 'dot';
    expect(isSolved(puzzle, marks)).toBe(false);
  });
});
