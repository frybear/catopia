// Makes sudoku puzzles, classic or with variant constraints:
//  1. a random complete grid (the answer),
//  2. lines, dots or cages that fit that answer,
//  3. start with every digit given, and take givens away one at a time,
//     keeping each removal only if the puzzle can still be solved by logic
//     (see grade.ts) at the asked difficulty. That also proves the solution
//     is unique.

import { logicSolve, type Tier } from './grade';
import { randomGrid } from './solver';
import {
  col,
  row,
  type Constraint,
  type ConstraintType,
  type Difficulty,
  type SudokuPuzzle,
  type Variant,
} from './types';

type Rng = () => number;

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const randInt = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

/** The up-to-8 cells around `i`. */
function around(i: number): number[] {
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const r = row(i) + dr, c = col(i) + dc;
      if (r >= 0 && r < 9 && c >= 0 && c < 9) out.push(r * 9 + c);
    }
  }
  return out;
}

/** The up-to-4 cells sharing an edge with `i`. */
function sides(i: number): number[] {
  return around(i).filter((j) => row(j) === row(i) || col(j) === col(i));
}

/** Tracks cells and diagonal steps already used by lines, so lines never overlap or cross. */
class LineSpace {
  used = new Set<number>();
  diagonals = new Set<string>();

  /** The diagonal between a and b crosses another line's diagonal. */
  crosses(a: number, b: number): boolean {
    if (row(a) === row(b) || col(a) === col(b)) return false;
    const other = [row(a) * 9 + col(b), row(b) * 9 + col(a)].sort((x, y) => x - y).join('-');
    return this.diagonals.has(other);
  }

  claim(cells: number[]) {
    cells.forEach((i) => this.used.add(i));
    for (let k = 0; k + 1 < cells.length; k++) {
      const a = cells[k], b = cells[k + 1];
      if (row(a) !== row(b) && col(a) !== col(b)) this.diagonals.add([a, b].sort((x, y) => x - y).join('-'));
    }
  }
}

const LINE_RULES = {
  /** Can `next` follow `path` on this kind of line, given the answer? */
  thermo: (path: number[], next: number, g: number[]) => g[next] > g[path[path.length - 1]],
  whisper: (path: number[], next: number, g: number[]) => Math.abs(g[next] - g[path[path.length - 1]]) >= 5,
  renban: (path: number[], next: number, g: number[], length: number) => {
    const ds = [...path, next].map((i) => g[i]);
    return new Set(ds).size === ds.length && Math.max(...ds) - Math.min(...ds) <= length - 1;
  },
};
type LineType = keyof typeof LINE_RULES;

const LINE_LENGTH: Record<LineType, [number, number]> = { thermo: [3, 6], whisper: [3, 7], renban: [3, 5] };

/** A random line of the given type that fits the answer, or null. */
function randomLine(type: LineType, g: number[], space: LineSpace, rng: Rng): number[] | null {
  const [min, max] = LINE_LENGTH[type];
  const length = randInt(rng, min, max);
  const free = [...Array(81).keys()].filter((i) => !space.used.has(i));
  for (let attempt = 0; attempt < 40; attempt++) {
    const path = [free[Math.floor(rng() * free.length)]];
    while (path.length < length) {
      const last = path[path.length - 1];
      const options = around(last).filter(
        (n) => !space.used.has(n) && !path.includes(n) && !space.crosses(last, n) && LINE_RULES[type](path, n, g, length),
      );
      if (!options.length) break;
      path.push(options[Math.floor(rng() * options.length)]);
    }
    if (path.length < min) continue;
    // A renban must end up as a full run of consecutive digits.
    if (type === 'renban') {
      const ds = path.map((i) => g[i]);
      if (Math.max(...ds) - Math.min(...ds) !== ds.length - 1) continue;
    }
    // A whisper or renban reads the same both ways; a thermo starts at its bulb.
    return path;
  }
  return null;
}

/** All dots that fit the answer, on cells sharing an edge. */
function allDots(type: 'kropki' | 'xv', g: number[], rng: Rng): Constraint[] {
  const out: Constraint[] = [];
  for (let a = 0; a < 81; a++) {
    for (const b of sides(a)) {
      if (b < a) continue;
      const x = g[a], y = g[b];
      if (type === 'kropki') {
        const white = Math.abs(x - y) === 1, black = x === 2 * y || y === 2 * x;
        // 1 and 2 fit both colors: pick one.
        if (white && black) out.push({ type, a, b, color: rng() < 0.5 ? 'white' : 'black' });
        else if (white) out.push({ type, a, b, color: 'white' });
        else if (black) out.push({ type, a, b, color: 'black' });
      } else if (x + y === 10 || x + y === 5) {
        out.push({ type, a, b, sum: x + y === 10 ? 10 : 5 });
      }
    }
  }
  return out;
}

/** Cages covering the whole grid, each with different digits, mostly 2-5 cells. */
function killerCages(g: number[], rng: Rng): Constraint[] {
  const cageOf = new Array(81).fill(-1);
  const cages: number[][] = [];
  for (const start of shuffle([...Array(81).keys()], rng)) {
    if (cageOf[start] !== -1) continue;
    const target = randInt(rng, 2, 5);
    const cage = [start];
    cageOf[start] = cages.length;
    while (cage.length < target) {
      const digits = new Set(cage.map((i) => g[i]));
      const options = cage.flatMap((i) => sides(i)).filter((n) => cageOf[n] === -1 && !digits.has(g[n]));
      if (!options.length) break;
      const n = options[Math.floor(rng() * options.length)];
      cageOf[n] = cages.length;
      cage.push(n);
    }
    cages.push(cage);
  }
  // Fold single-cell cages into a neighboring cage when the digit fits.
  for (const [ci, cage] of cages.entries()) {
    if (cage.length !== 1) continue;
    const i = cage[0];
    for (const n of shuffle(sides(i), rng)) {
      const other = cages[cageOf[n]];
      if (other !== cage && other.length < 6 && !other.some((j) => g[j] === g[i])) {
        other.push(i);
        cageOf[i] = cageOf[n];
        cages[ci] = [];
        break;
      }
    }
  }
  return cages
    .filter((c) => c.length)
    .map((cells) => ({ type: 'killer' as const, cells, sum: cells.reduce((s, i) => s + g[i], 0) }));
}

/** How many lines or dots each variant aims for (before givens make it unique). */
const TARGET: Record<Exclude<ConstraintType, 'killer'>, number> = {
  thermo: 9,
  whisper: 9,
  renban: 9,
  kropki: 20,
  xv: 18,
};

export function constraintsFor(variant: Variant, g: number[], rng: Rng): Constraint[] {
  if (variant === 'classic') return [];
  if (variant === 'killer') return killerCages(g, rng);
  const types: Exclude<ConstraintType, 'killer'>[] =
    variant === 'mixed' ? shuffle(['thermo', 'renban', 'whisper', 'kropki', 'xv'] as const, rng).slice(0, 3) : [variant];
  const out: Constraint[] = [];
  const space = new LineSpace();
  for (const type of types) {
    const want = Math.ceil(TARGET[type] / types.length);
    if (type === 'kropki' || type === 'xv') {
      out.push(...shuffle(allDots(type, g, rng), rng).slice(0, want));
      continue;
    }
    for (let n = 0, tries = 0; n < want && tries < want * 6; tries++) {
      const cells = randomLine(type, g, space, rng);
      if (!cells) continue;
      space.claim(cells);
      out.push({ type, cells });
      n++;
    }
  }
  return out;
}

export const TIER_OF: Record<Difficulty, Tier> = { easy: 1, medium: 2, hard: 3 };

/** Givens put back after removal, so easier puzzles also start with more digits. */
const EXTRA_GIVENS: Record<Difficulty, number> = { easy: 10, medium: 4, hard: 0 };

/** Fresh grids to try before settling for the closest grade found. */
const ATTEMPTS = 12;

/**
 * Makes a puzzle of the asked difficulty. Givens are removed one at a time,
 * each removal kept only while the puzzle stays solvable with techniques up to
 * that difficulty, which also keeps the solution unique. If the result turns
 * out easier than asked, it tries again with a fresh grid.
 */
export function generateSudoku(variant: Variant, difficulty: Difficulty = 'medium', rng: Rng = Math.random): SudokuPuzzle {
  const want = TIER_OF[difficulty];
  let best: { givens: number[]; constraints: Constraint[]; solution: number[]; tier: Tier } | null = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const solution = randomGrid(rng);
    const constraints = constraintsFor(variant, solution, rng);
    const givens = [...solution];
    for (const i of shuffle([...Array(81).keys()], rng)) {
      givens[i] = 0;
      if (!logicSolve(givens, constraints, want).solved) givens[i] = solution[i];
    }
    // Easier grades also get a few givens back, as long as the grade holds.
    let tier = logicSolve(givens, constraints, want).tier;
    const extra = shuffle(givens.flatMap((d, i) => (d ? [] : [i])), rng).slice(0, EXTRA_GIVENS[difficulty]);
    for (const i of extra) {
      givens[i] = solution[i];
      const after = logicSolve(givens, constraints, want).tier;
      if (after < tier) givens[i] = 0;
    }
    tier = logicSolve(givens, constraints, want).tier;
    if (!best || tier > best.tier) best = { givens, constraints, solution, tier };
    if (tier === want) break;
  }
  const { givens, constraints, solution, tier } = best!;
  return { variant, difficulty: DIFFICULTY_OF[tier], givens, constraints, solution };
}

const DIFFICULTY_OF: Record<Tier, Difficulty> = { 1: 'easy', 2: 'medium', 3: 'hard' };
