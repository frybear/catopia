// Grades a sudoku by solving it the way a person would: always with the
// easiest technique that still makes progress, never by guessing. The grade is
// the hardest tier the solve needed.
//
//  1 (easy)    singles, plus the direct reading of each variant rule
//  2 (medium)  pointing and claiming, naked and hidden pairs and triples
//  3 (hard)    X-wings and swordfish, and "if this cell were d, a contradiction
//              follows quickly" on cells with two candidates
//
// Each technique only removes candidates that can't be in any solution, so a
// solve that finishes also proves the puzzle has exactly one solution.

import { ALL, bit, distinctGroups, lowest, popcount, propagator, satisfies, UNITS } from './solver';
import { col, row, type Constraint } from './types';

export type Tier = 1 | 2 | 3;

export interface LogicResult {
  solved: boolean;
  /** The hardest tier used. Meaningful when solved. */
  tier: Tier;
  grid: number[];
}

/** Every way to choose `n` items from `items`. */
function combinations<T>(items: T[], n: number): T[][] {
  const out: T[][] = [];
  const pick = (start: number, chosen: T[]) => {
    if (chosen.length === n) {
      out.push([...chosen]);
      return;
    }
    for (let k = start; k <= items.length - (n - chosen.length); k++) {
      chosen.push(items[k]);
      pick(k + 1, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return out;
}

/** The 54 box/line intersections: [box cells, line cells, shared cells]. */
const INTERSECTIONS: [number[], number[], number[]][] = [];
for (let b = 0; b < 9; b++) {
  const boxCells = UNITS[18 + b];
  for (let k = 0; k < 3; k++) {
    const r = Math.floor(b / 3) * 3 + k;
    const c = (b % 3) * 3 + k;
    const rowCells = UNITS[2 * r], colCells = UNITS[2 * c + 1];
    INTERSECTIONS.push([boxCells, rowCells, boxCells.filter((i) => row(i) === r)]);
    INTERSECTIONS.push([boxCells, colCells, boxCells.filter((i) => col(i) === c)]);
  }
}
export const ROWS = Array.from({ length: 9 }, (_, r) => UNITS[2 * r]);
export const COLS = Array.from({ length: 9 }, (_, c) => UNITS[2 * c + 1]);

/**
 * One deduction a technique found, described well enough to explain it.
 * `removals` lists candidates to take away: [cell, digit mask].
 */
export type Deduction =
  | { kind: 'pointing'; digit: number; box: number[]; line: number[]; shared: number[]; removals: Removal[] }
  | { kind: 'claiming'; digit: number; box: number[]; line: number[]; shared: number[]; removals: Removal[] }
  | { kind: 'nakedSubset'; group: number[]; cells: number[]; digits: number[]; removals: Removal[] }
  | { kind: 'hiddenSubset'; group: number[]; cells: number[]; digits: number[]; removals: Removal[] }
  | { kind: 'fish'; digit: number; byRows: boolean; lines: number[]; across: number[]; removals: Removal[] }
  | { kind: 'forcing'; cell: number; digit: number; removals: Removal[] };
export type Removal = [cell: number, mask: number];

/** Takes `mask` from every cell in `cells` except those in `keep`. */
function removalsFrom(cand: Int32Array, cells: number[], keep: number[] | Set<number>, mask: number): Removal[] {
  const kept = keep instanceof Set ? keep : new Set(keep);
  const out: Removal[] = [];
  for (const j of cells) if (!kept.has(j) && cand[j] & mask) out.push([j, cand[j] & mask]);
  return out;
}

/** Applies a deduction's removals. False if a cell runs out of candidates. */
export function applyRemovals(cand: Int32Array, removals: Removal[]): boolean {
  for (const [i, m] of removals) {
    cand[i] &= ~m;
    if (!cand[i]) return false;
  }
  return true;
}

/**
 * Pointing: a digit in a box only sits on one line, so it leaves the rest of
 * the line. Claiming: a digit in a line only sits in one box, so it leaves the
 * rest of the box.
 */
export function findLocked(cand: Int32Array): Deduction | null {
  for (const [box, line, shared] of INTERSECTIONS) {
    const inShared = shared.reduce((m, i) => m | cand[i], 0);
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      if (!(inShared & m) || shared.some((i) => cand[i] === m)) continue;
      const boxElsewhere = box.some((i) => !shared.includes(i) && cand[i] & m);
      const lineElsewhere = line.some((i) => !shared.includes(i) && cand[i] & m);
      if (boxElsewhere === lineElsewhere) continue;
      // Box confined to the line → clear the line (pointing), and the reverse.
      const removals = removalsFrom(cand, boxElsewhere ? box : line, shared, m);
      if (removals.length) return { kind: lineElsewhere ? 'pointing' : 'claiming', digit: d, box, line, shared, removals };
    }
  }
  return null;
}

/** n cells of a group sharing n digits between them; or n digits confined to n cells of a unit. */
export function findSubset(cand: Int32Array, groups: number[][], n: number): Deduction | null {
  for (const g of groups) {
    const open = g.filter((i) => popcount(cand[i]) > 1);
    if (open.length <= n) continue;
    for (const cells of combinations(open, n)) {
      const union = cells.reduce((m, i) => m | cand[i], 0);
      if (popcount(union) !== n) continue;
      const removals = removalsFrom(cand, open, cells, union);
      if (removals.length) return { kind: 'nakedSubset', group: g, cells, digits: digitsIn(union), removals };
    }
  }
  for (const unit of UNITS) {
    const open = unit.filter((i) => popcount(cand[i]) > 1);
    if (open.length <= n) continue;
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => open.some((i) => cand[i] & bit(d)));
    for (const ds of combinations(digits, n)) {
      const mask = ds.reduce((m, d) => m | bit(d), 0);
      const where = open.filter((i) => cand[i] & mask);
      if (where.length !== n) continue;
      const removals: Removal[] = where.flatMap((i) => (cand[i] & ~mask ? [[i, cand[i] & ~mask] as Removal] : []));
      if (removals.length) return { kind: 'hiddenSubset', group: unit, cells: where, digits: ds, removals };
    }
  }
  return null;
}

/** X-wing (n = 2) and swordfish (n = 3), in both directions. */
export function findFish(cand: Int32Array, n: number): Deduction | null {
  for (const byRows of [true, false]) {
    const lines = byRows ? ROWS : COLS;
    const cross = byRows ? col : row;
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      const spots = lines.map((line) => {
        if (line.some((i) => cand[i] === m)) return 0;
        return line.reduce((s, i) => (cand[i] & m ? s | (1 << cross(i)) : s), 0);
      });
      const usable = [...spots.keys()].filter((k) => spots[k] && popcount(spots[k]) <= n);
      for (const chosen of combinations(usable, n)) {
        const covered = chosen.reduce((s, k) => s | spots[k], 0);
        if (popcount(covered) !== n) continue;
        const across = [...Array(9).keys()].filter((x) => covered & (1 << x));
        const keep = new Set(chosen.flatMap((k) => lines[k]));
        const others = across.flatMap((x) => (byRows ? COLS[x] : ROWS[x]));
        const removals = removalsFrom(cand, others, keep, m);
        if (removals.length) return { kind: 'fish', digit: d, byRows, lines: chosen, across, removals };
      }
    }
  }
  return null;
}

/** On cells with two candidates, rules out a digit if trying it quickly breaks the grid. */
export function findForcing(cand: Int32Array, propagate: (c: Int32Array) => boolean): Deduction | null {
  for (let i = 0; i < 81; i++) {
    if (popcount(cand[i]) !== 2) continue;
    for (const m of [cand[i] & -cand[i], cand[i] & (cand[i] - 1)]) {
      const trial = cand.slice();
      trial[i] = m;
      if (!propagate(trial)) return { kind: 'forcing', cell: i, digit: lowest(m), removals: [[i, m]] };
    }
  }
  return null;
}

const digitsIn = (mask: number) => [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => mask & bit(d));

/** The tier-2 and tier-3 techniques, easiest first. */
export function techniqueList(
  constraints: Constraint[],
  propagate = propagator(constraints),
): [Tier, (c: Int32Array) => Deduction | null][] {
  const groups = distinctGroups(constraints);
  return [
    [2, findLocked],
    [2, (c) => findSubset(c, groups, 2)],
    [2, (c) => findSubset(c, groups, 3)],
    [3, (c) => findFish(c, 2)],
    [3, (c) => findFish(c, 3)],
    [3, (c) => findForcing(c, propagate)],
  ];
}

/** Solves using techniques up to `maxTier`. */
export function logicSolve(givens: ArrayLike<number>, constraints: Constraint[], maxTier: Tier = 3): LogicResult {
  const propagate = propagator(constraints);
  const cand = new Int32Array(81).fill(ALL);
  for (let i = 0; i < 81; i++) if (givens[i]) cand[i] = bit(givens[i]);
  let tier: Tier = 1;
  const fail = (): LogicResult => ({ solved: false, tier, grid: Array.from(cand, (m) => (popcount(m) === 1 ? lowest(m) : 0)) });

  const techniques = techniqueList(constraints, propagate);

  if (!propagate(cand)) return fail();
  for (;;) {
    if (cand.every((m) => popcount(m) === 1)) break;
    let progressed = false;
    for (const [t, technique] of techniques) {
      if (t > maxTier) break;
      const found = technique(cand);
      if (found) {
        if (!applyRemovals(cand, found.removals) || !propagate(cand)) return fail();
        if (t > tier) tier = t;
        progressed = true;
        break; // go back to the easiest techniques
      }
    }
    if (!progressed) return fail();
  }
  const grid = Array.from(cand, lowest);
  const valid = constraints.every((c) => satisfies(c, grid));
  return { solved: valid, tier, grid };
}

/** The tier a puzzle needs, or null if these techniques can't solve it. */
export function gradeSudoku(givens: ArrayLike<number>, constraints: Constraint[]): Tier | null {
  const r = logicSolve(givens, constraints, 3);
  return r.solved ? r.tier : null;
}
