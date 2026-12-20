// A sudoku solver that understands the variant constraints. Each cell keeps a
// bitmask of candidate digits (bit d-1 = digit d). It narrows candidates with
// the usual sudoku rules and with each constraint, then guesses on the cell
// with the fewest candidates and backtracks. Every narrowing step only removes
// digits that truly can't fit, so no solution is ever missed.

import { box, col, row, type Constraint } from './types';

export const ALL = 0x1ff;
export const bit = (d: number) => 1 << (d - 1);
export const popcount = (m: number) => {
  let n = 0;
  while (m) {
    m &= m - 1;
    n++;
  }
  return n;
};
export const lowest = (m: number) => 31 - Math.clz32(m & -m) + 1; // smallest digit in m
const highest = (m: number) => 31 - Math.clz32(m) + 1; // largest digit in m
export const digitsOf = (m: number) => {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (m & bit(d)) out.push(d);
  return out;
};

/** The 27 rows, columns and boxes. */
export const UNITS: number[][] = [];
for (let k = 0; k < 9; k++) {
  UNITS.push([...Array(9).keys()].map((j) => k * 9 + j));
  UNITS.push([...Array(9).keys()].map((j) => j * 9 + k));
}
for (let b = 0; b < 9; b++) UNITS.push([...Array(81).keys()].filter((i) => box(i) === b));

/** For each digit, the digits that may sit next to it under a pair rule. */
type PartnerTable = number[]; // index d (1..9) -> mask
const partnerTable = (ok: (a: number, b: number) => boolean): PartnerTable => {
  const t = [0];
  for (let a = 1; a <= 9; a++) {
    let m = 0;
    for (let b = 1; b <= 9; b++) if (ok(a, b)) m |= bit(b);
    t.push(m);
  }
  return t;
};
const WHISPER = partnerTable((a, b) => Math.abs(a - b) >= 5);
const WHITE = partnerTable((a, b) => Math.abs(a - b) === 1);
const BLACK = partnerTable((a, b) => a === 2 * b || b === 2 * a);
const X = partnerTable((a, b) => a + b === 10);
const V = partnerTable((a, b) => a + b === 5);

/** Digit sets (masks) of `size` different digits adding up to `sum`. */
const comboCache = new Map<string, number[]>();
export function killerCombos(size: number, sum: number): number[] {
  const key = `${size}:${sum}`;
  let list = comboCache.get(key);
  if (!list) {
    list = [];
    for (let m = 1; m <= ALL; m++) {
      if (popcount(m) === size && digitsOf(m).reduce((a, b) => a + b, 0) === sum) list.push(m);
    }
    comboCache.set(key, list);
  }
  return list;
}

/** Narrows candidates. Returns 0 if a cell runs out of candidates, else 1, or 2 if anything changed. */
export type Pruner = (cand: Int32Array) => 0 | 1 | 2;

/** Applies `mask` to cell i, tracking changes and dead ends. */
function narrow(cand: Int32Array, i: number, mask: number, state: { changed: boolean }): boolean {
  const next = cand[i] & mask;
  if (next !== cand[i]) {
    cand[i] = next;
    state.changed = true;
  }
  return next !== 0;
}
const result = (ok: boolean, state: { changed: boolean }): 0 | 1 | 2 => (!ok ? 0 : state.changed ? 2 : 1);

/** Removes from `a` the digits with no partner left in `b`, and the other way round. */
function prunePair(cand: Int32Array, a: number, b: number, table: PartnerTable, state: { changed: boolean }): boolean {
  let supportA = 0, supportB = 0;
  for (let d = 1; d <= 9; d++) {
    if (cand[a] & bit(d) && table[d] & cand[b]) supportA |= bit(d);
    if (cand[b] & bit(d) && table[d] & cand[a]) supportB |= bit(d);
  }
  return narrow(cand, a, supportA, state) && narrow(cand, b, supportB, state);
}

export function pruner(c: Constraint): Pruner {
  switch (c.type) {
    case 'thermo':
      return (cand) => {
        const state = { changed: false };
        // Each cell must be above the smallest option before it and below the largest after it.
        let lo = 0;
        for (const i of c.cells) {
          if (!narrow(cand, i, ~((1 << lo) - 1), state)) return 0;
          lo = lowest(cand[i]);
        }
        let hi = 10;
        for (let k = c.cells.length - 1; k >= 0; k--) {
          const i = c.cells[k];
          if (!narrow(cand, i, (1 << (hi - 1)) - 1, state)) return 0;
          hi = highest(cand[i]);
        }
        return result(true, state);
      };
    case 'whisper':
      return (cand) => {
        const state = { changed: false };
        for (let k = 0; k + 1 < c.cells.length; k++) {
          if (!prunePair(cand, c.cells[k], c.cells[k + 1], WHISPER, state)) return 0;
        }
        return result(true, state);
      };
    case 'kropki':
      return (cand) => {
        const state = { changed: false };
        return result(prunePair(cand, c.a, c.b, c.color === 'white' ? WHITE : BLACK, state), state);
      };
    case 'xv':
      return (cand) => {
        const state = { changed: false };
        return result(prunePair(cand, c.a, c.b, c.sum === 10 ? X : V, state), state);
      };
    case 'renban': {
      const n = c.cells.length;
      const windows: number[] = [];
      for (let s = 1; s + n - 1 <= 9; s++) windows.push(((1 << n) - 1) << (s - 1));
      return (cand) => {
        // Keep digits that belong to some run of n digits every cell can still fit into.
        let allowed = 0;
        for (const w of windows) if (c.cells.every((i) => cand[i] & w)) allowed |= w;
        const state = { changed: false };
        for (const i of c.cells) if (!narrow(cand, i, allowed, state)) return 0;
        return result(true, state);
      };
    }
    case 'killer': {
      const combos = killerCombos(c.cells.length, c.sum);
      return (cand) => {
        let fixed = 0;
        for (const i of c.cells) if (popcount(cand[i]) === 1) fixed |= cand[i];
        let allowed = 0;
        for (const m of combos) {
          if ((m & fixed) !== fixed) continue;
          let union = 0, ok = true;
          for (const i of c.cells) {
            const options = cand[i] & m;
            if (!options) {
              ok = false;
              break;
            }
            union |= options;
          }
          // The cells need as many different digits as there are cells.
          if (ok && popcount(union) >= c.cells.length) allowed |= m;
        }
        const state = { changed: false };
        for (const i of c.cells) if (!narrow(cand, i, allowed, state)) return 0;
        return result(true, state);
      };
    }
  }
}

/** True if a complete grid follows the constraint exactly. */
export function satisfies(c: Constraint, grid: ArrayLike<number>): boolean {
  switch (c.type) {
    case 'thermo':
      return c.cells.every((i, k) => k === 0 || grid[i] > grid[c.cells[k - 1]]);
    case 'whisper':
      return c.cells.every((i, k) => k === 0 || Math.abs(grid[i] - grid[c.cells[k - 1]]) >= 5);
    case 'renban': {
      const ds = c.cells.map((i) => grid[i]);
      return new Set(ds).size === ds.length && Math.max(...ds) - Math.min(...ds) === ds.length - 1;
    }
    case 'kropki': {
      const x = grid[c.a], y = grid[c.b];
      return c.color === 'white' ? Math.abs(x - y) === 1 : x === 2 * y || y === 2 * x;
    }
    case 'xv':
      return grid[c.a] + grid[c.b] === c.sum;
    case 'killer': {
      const ds = c.cells.map((i) => grid[i]);
      return new Set(ds).size === ds.length && ds.reduce((a, b) => a + b, 0) === c.sum;
    }
  }
}

/** Cells that must all differ: rows, columns, boxes, plus renban lines and killer cages. */
export function distinctGroups(constraints: Constraint[]): number[][] {
  return [...UNITS, ...constraints.flatMap((c) => (c.type === 'renban' || c.type === 'killer' ? [c.cells] : []))];
}

/**
 * The basic deductions, repeated until nothing changes: a solved cell's digit
 * leaves its groups, a digit with one place left in a unit goes there, and each
 * constraint trims candidates. Returns false on a contradiction.
 */
export function propagator(constraints: Constraint[]): (cand: Int32Array) => boolean {
  const pruners = constraints.map(pruner);
  const groups = distinctGroups(constraints);
  const groupsOf: number[][] = Array.from({ length: 81 }, () => []);
  groups.forEach((g, gi) => g.forEach((i) => groupsOf[i].push(gi)));

  return (cand: Int32Array): boolean => {
    for (let changed = true; changed; ) {
      changed = false;
      // A solved cell's digit leaves every group it is in.
      for (let i = 0; i < 81; i++) {
        const m = cand[i];
        if (popcount(m) !== 1) continue;
        for (const gi of groupsOf[i]) {
          for (const j of groups[gi]) {
            if (j !== i && cand[j] & m) {
              cand[j] &= ~m;
              if (!cand[j]) return false;
              changed = true;
            }
          }
        }
      }
      // A digit with one place left in a row, column or box goes there.
      for (const unit of UNITS) {
        let seen = 0, twice = 0;
        for (const i of unit) {
          twice |= seen & cand[i];
          seen |= cand[i];
        }
        if (seen !== ALL) return false;
        const once = seen & ~twice;
        if (!once) continue;
        for (const i of unit) {
          const m = cand[i] & once;
          if (m && cand[i] !== m) {
            if (popcount(m) > 1) return false; // two digits need the same cell
            cand[i] = m;
            changed = true;
          }
        }
      }
      for (const p of pruners) {
        const r = p(cand);
        if (r === 0) return false;
        if (r === 2) changed = true;
      }
    }
    return true;
  };
}

export interface SolveOptions {
  /** Stop after this many solutions. */
  limit?: number;
  /** Shuffle guesses, to make random grids. */
  rng?: () => number;
  /** Give up after this many guesses; the result then says `complete: false`. */
  maxGuesses?: number;
}

export interface SolveResult {
  solutions: number[][];
  /** False if the search gave up before finishing. */
  complete: boolean;
}

/** Finds up to `limit` solutions (as 81-digit arrays). */
export function solveSudoku(givens: ArrayLike<number>, constraints: Constraint[], opts: SolveOptions = {}): number[][] {
  return searchSudoku(givens, constraints, opts).solutions;
}

export function searchSudoku(givens: ArrayLike<number>, constraints: Constraint[], opts: SolveOptions = {}): SolveResult {
  const limit = opts.limit ?? 2;
  let guessesLeft = opts.maxGuesses ?? Infinity;
  let complete = true;
  const rng = opts.rng;
  const propagate = propagator(constraints);
  const solutions: number[][] = [];

  const search = (cand: Int32Array) => {
    if (solutions.length >= limit || !propagate(cand)) return;
    let pick = -1, fewest = 10;
    for (let i = 0; i < 81; i++) {
      const n = popcount(cand[i]);
      if (n > 1 && n < fewest) {
        fewest = n;
        pick = i;
        if (n === 2) break;
      }
    }
    if (pick === -1) {
      const grid = Array.from(cand, lowest);
      if (constraints.every((c) => satisfies(c, grid))) solutions.push(grid);
      return;
    }
    const options = digitsOf(cand[pick]);
    if (rng) {
      for (let k = options.length - 1; k > 0; k--) {
        const j = Math.floor(rng() * (k + 1));
        [options[k], options[j]] = [options[j], options[k]];
      }
    }
    for (const d of options) {
      if (--guessesLeft < 0) {
        complete = false;
        return;
      }
      const next = cand.slice();
      next[pick] = bit(d);
      search(next);
      if (solutions.length >= limit) return;
    }
  };

  const start = new Int32Array(81).fill(ALL);
  for (let i = 0; i < 81; i++) {
    const d = givens[i];
    if (d) start[i] = bit(d);
  }
  search(start);
  return { solutions, complete };
}

export function countSolutions(givens: ArrayLike<number>, constraints: Constraint[], limit = 2): number {
  return solveSudoku(givens, constraints, { limit }).length;
}

/**
 * True only if the puzzle is proven to have exactly one solution within the
 * guess budget. Running out of budget counts as "not proven".
 */
export function isProvenUnique(givens: ArrayLike<number>, constraints: Constraint[], maxGuesses: number): boolean {
  const { solutions, complete } = searchSudoku(givens, constraints, { limit: 2, maxGuesses });
  return complete && solutions.length === 1;
}

/** A random complete sudoku grid. */
export function randomGrid(rng: () => number = Math.random): number[] {
  return solveSudoku(new Array(81).fill(0), [], { limit: 1, rng })[0];
}

export { box, col, row };
