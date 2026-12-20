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

/** 0 = contradiction, 1 = nothing found, 2 = candidates removed. */
type Step = 0 | 1 | 2;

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
const ROWS = Array.from({ length: 9 }, (_, r) => UNITS[2 * r]);
const COLS = Array.from({ length: 9 }, (_, c) => UNITS[2 * c + 1]);

/** Removes `mask` from every cell in `cells` except those in `keep`. */
function removeFrom(cand: Int32Array, cells: number[], keep: Set<number> | number[], mask: number): Step {
  const kept = keep instanceof Set ? keep : new Set(keep);
  let changed = false;
  for (const j of cells) {
    if (kept.has(j) || !(cand[j] & mask)) continue;
    cand[j] &= ~mask;
    if (!cand[j]) return 0;
    changed = true;
  }
  return changed ? 2 : 1;
}

/** If a digit in a box only sits on one line (or the reverse), it leaves the rest of the other. */
function lockedCandidates(cand: Int32Array): Step {
  for (const [boxCells, line, shared] of INTERSECTIONS) {
    const inShared = shared.reduce((m, i) => m | cand[i], 0);
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      if (!(inShared & m)) continue;
      const solvedHere = shared.some((i) => cand[i] === m);
      if (solvedHere) continue;
      const boxElsewhere = boxCells.some((i) => !shared.includes(i) && cand[i] & m);
      const lineElsewhere = line.some((i) => !shared.includes(i) && cand[i] & m);
      if (boxElsewhere === lineElsewhere) continue;
      const r = removeFrom(cand, boxElsewhere ? boxCells : line, shared, m);
      if (r !== 1) return r;
    }
  }
  return 1;
}

/** n cells of a group sharing n digits between them; or n digits confined to n cells of a unit. */
function subsets(cand: Int32Array, groups: number[][], n: number): Step {
  for (const g of groups) {
    const open = g.filter((i) => popcount(cand[i]) > 1);
    if (open.length <= n) continue;
    for (const cells of combinations(open, n)) {
      const union = cells.reduce((m, i) => m | cand[i], 0);
      if (popcount(union) !== n) continue;
      const r = removeFrom(cand, open, cells, union);
      if (r !== 1) return r;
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
      let changed = false;
      for (const i of where) {
        if (cand[i] & ~mask) {
          cand[i] &= mask;
          changed = true;
        }
      }
      if (changed) return 2;
    }
  }
  return 1;
}

/** X-wing (n = 2) and swordfish (n = 3), in both directions. */
function fish(cand: Int32Array, n: number): Step {
  for (const [lines, cross] of [
    [ROWS, col],
    [COLS, row],
  ] as const) {
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      const spots = lines.map((line) => {
        if (line.some((i) => cand[i] === m)) return 0;
        return line.reduce((s, i) => (cand[i] & m ? s | (1 << cross(i)) : s), 0);
      });
      const candidates = [...spots.keys()].filter((k) => spots[k] && popcount(spots[k]) <= n);
      for (const chosen of combinations(candidates, n)) {
        const covered = chosen.reduce((s, k) => s | spots[k], 0);
        if (popcount(covered) !== n) continue;
        const keep = new Set(chosen.flatMap((k) => lines[k]));
        const others: number[] = [];
        for (let x = 0; x < 9; x++) if (covered & (1 << x)) others.push(...(lines === ROWS ? COLS[x] : ROWS[x]));
        const r = removeFrom(cand, others, keep, m);
        if (r !== 1) return r;
      }
    }
  }
  return 1;
}

/** On cells with two candidates, rules out a digit if trying it breaks the grid. */
function shortForcing(cand: Int32Array, propagate: (c: Int32Array) => boolean): Step {
  for (let i = 0; i < 81; i++) {
    if (popcount(cand[i]) !== 2) continue;
    for (const m of [cand[i] & -cand[i], cand[i] & (cand[i] - 1)]) {
      const trial = cand.slice();
      trial[i] = m;
      if (!propagate(trial)) {
        cand[i] &= ~m;
        return 2;
      }
    }
  }
  return 1;
}

/** Solves using techniques up to `maxTier`. */
export function logicSolve(givens: ArrayLike<number>, constraints: Constraint[], maxTier: Tier = 3): LogicResult {
  const propagate = propagator(constraints);
  const groups = distinctGroups(constraints);
  const cand = new Int32Array(81).fill(ALL);
  for (let i = 0; i < 81; i++) if (givens[i]) cand[i] = bit(givens[i]);
  let tier: Tier = 1;
  const fail = (): LogicResult => ({ solved: false, tier, grid: Array.from(cand, (m) => (popcount(m) === 1 ? lowest(m) : 0)) });

  const techniques: [Tier, (c: Int32Array) => Step][] = [
    [2, lockedCandidates],
    [2, (c) => subsets(c, groups, 2)],
    [2, (c) => subsets(c, groups, 3)],
    [3, (c) => fish(c, 2)],
    [3, (c) => fish(c, 3)],
    [3, (c) => shortForcing(c, propagate)],
  ];

  if (!propagate(cand)) return fail();
  for (;;) {
    if (cand.every((m) => popcount(m) === 1)) break;
    let progressed = false;
    for (const [t, technique] of techniques) {
      if (t > maxTier) break;
      const r = technique(cand);
      if (r === 0 || (r === 2 && !propagate(cand))) return fail();
      if (r === 2) {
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
