// Star Battle: place stars so every row, column and region has exactly `stars`
// of them, and no two stars touch, not even diagonally.
//
// Puzzles are generated in the browser:
//  1. place a random valid set of stars,
//  2. grow regions around them so each region holds exactly `stars` stars,
//  3. move region borders around until the puzzle has exactly one solution
//     and needs the asked techniques (see grade.ts).

import { gradeStarBattle, logicSolve, type Tier } from './grade';

/** Board size. */
export type Level = 'small' | 'medium' | 'large';

export const LEVELS: Record<Level, { label: string; size: number; stars: number }> = {
  small: { label: '6×6', size: 6, stars: 1 },
  medium: { label: '8×8', size: 8, stars: 1 },
  large: { label: '10×10 ★★', size: 10, stars: 2 },
};

export type Difficulty = 'easy' | 'medium' | 'hard';

export const DIFFICULTIES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const TIER_OF: Record<Difficulty, Tier> = { easy: 1, medium: 2, hard: 3 };
const DIFFICULTY_OF: Record<Tier, Difficulty> = { 1: 'easy', 2: 'medium', 3: 'hard' };

export interface Puzzle {
  size: number;
  stars: number;
  /** Region number (0..size-1) for each cell, row by row. */
  regions: number[];
  /** The only solution, as a true for each star cell. */
  solution: boolean[];
  /** The grade it got (it can come out easier than asked). */
  difficulty: Difficulty;
}

type Rng = () => number;

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The up-to-4 cells sharing an edge with `i`. */
function sideNeighbors(size: number, i: number): number[] {
  const r = Math.floor(i / size), c = i % size;
  const out: number[] = [];
  if (r > 0) out.push(i - size);
  if (r < size - 1) out.push(i + size);
  if (c > 0) out.push(i - 1);
  if (c < size - 1) out.push(i + 1);
  return out;
}

/** All ways to pick `k` columns in one row with no two side by side. */
function rowPatterns(size: number, k: number): number[][] {
  const out: number[][] = [];
  const pick = (start: number, chosen: number[]) => {
    if (chosen.length === k) {
      out.push([...chosen]);
      return;
    }
    for (let c = start; c < size; c++) {
      chosen.push(c);
      pick(c + 2, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return out;
}

const patternCache = new Map<string, number[][]>();
function patternsFor(size: number, k: number): number[][] {
  const key = `${size}:${k}`;
  let p = patternCache.get(key);
  if (!p) patternCache.set(key, (p = rowPatterns(size, k)));
  return p;
}

/** A random valid star layout (rows and columns only; regions come later). */
export function randomStars(size: number, k: number, rng: Rng): boolean[] | null {
  const patterns = patternsFor(size, k);
  const colCount = new Array(size).fill(0);
  const rows: number[][] = [];
  const place = (r: number): boolean => {
    if (r === size) return colCount.every((n) => n === k);
    for (const p of shuffle(patterns, rng)) {
      const above = rows[r - 1];
      // No star directly or diagonally below a star in the row above.
      if (above && p.some((c) => above.some((a) => Math.abs(a - c) <= 1))) continue;
      if (p.some((c) => colCount[c] >= k)) continue;
      // Each column still needs to be fillable in the rows left.
      p.forEach((c) => colCount[c]++);
      const rowsLeft = size - r - 1;
      const feasible = colCount.every((n) => k - n <= Math.ceil(rowsLeft / 2));
      rows.push(p);
      if (feasible && place(r + 1)) return true;
      rows.pop();
      p.forEach((c) => colCount[c]--);
    }
    return false;
  };
  if (!place(0)) return null;
  const grid = new Array(size * size).fill(false);
  rows.forEach((p, r) => p.forEach((c) => (grid[r * size + c] = true)));
  return grid;
}

/** Splits the grid into connected areas grown at random from the given seed cells. */
function growFrom(size: number, seeds: number[], rng: Rng): number[] {
  const owner = new Array(size * size).fill(-1);
  seeds.forEach((s, i) => (owner[s] = i));
  let frontier: [number, number][] = [];
  const addFrontier = (cell: number) => {
    for (const n of sideNeighbors(size, cell)) if (owner[n] === -1) frontier.push([n, owner[cell]]);
  };
  seeds.forEach(addFrontier);
  while (frontier.length) {
    const idx = Math.floor(rng() * frontier.length);
    const [cell, region] = frontier[idx];
    frontier[idx] = frontier[frontier.length - 1];
    frontier.pop();
    if (owner[cell] !== -1) continue;
    owner[cell] = region;
    addFrontier(cell);
  }
  return owner;
}

/** Regions with exactly k stars each, or null if this attempt didn't work out. */
export function regionsAround(size: number, k: number, stars: boolean[], rng: Rng): number[] | null {
  const starCells = stars.flatMap((s, i) => (s ? [i] : []));
  const pieces = growFrom(size, starCells, rng); // one piece per star
  if (k === 1) return pieces;
  // Pair up neighboring pieces so each region gets k = 2 stars.
  const touching = Array.from({ length: starCells.length }, () => new Set<number>());
  for (let i = 0; i < size * size; i++) {
    for (const n of sideNeighbors(size, i)) {
      if (pieces[i] !== pieces[n]) touching[pieces[i]].add(pieces[n]);
    }
  }
  // Find a pairing by backtracking, always pairing the piece with the fewest
  // free neighbors next. Gives up (null) after a bounded amount of work.
  const partner = new Array(starCells.length).fill(-1);
  let budget = 2000;
  const pairUp = (): boolean => {
    if (--budget < 0) return false;
    let pick = -1, fewest = Infinity;
    for (let a = 0; a < starCells.length; a++) {
      if (partner[a] !== -1) continue;
      let free = 0;
      for (const b of touching[a]) if (partner[b] === -1) free++;
      if (free < fewest) {
        fewest = free;
        pick = a;
      }
    }
    if (pick === -1) return true; // everyone paired
    if (fewest === 0) return false;
    for (const b of shuffle([...touching[pick]].filter((b) => partner[b] === -1), rng)) {
      partner[pick] = b;
      partner[b] = pick;
      if (pairUp()) return true;
      partner[pick] = partner[b] = -1;
    }
    return false;
  };
  if (!pairUp()) return null;
  const regionOf = new Array(starCells.length).fill(-1);
  let next = 0;
  for (let a = 0; a < starCells.length; a++) {
    if (regionOf[a] === -1) regionOf[a] = regionOf[partner[a]] = next++;
  }
  return pieces.map((p) => regionOf[p]);
}

interface SolverTables {
  /** Each way to place k stars in a row, as a bitmask of columns. */
  masks: number[];
  /** For each pattern, the patterns that may come in the next row (no touching). */
  below: number[][];
}

const tableCache = new Map<string, SolverTables>();
function tablesFor(size: number, k: number): SolverTables {
  const key = `${size}:${k}`;
  let t = tableCache.get(key);
  if (!t) {
    const masks = patternsFor(size, k).map((cols) => cols.reduce((m, c) => m | (1 << c), 0));
    const below = masks.map((m) => {
      const blocked = m | (m << 1) | (m >> 1);
      return masks.flatMap((q, j) => ((q & blocked) === 0 ? [j] : []));
    });
    tableCache.set(key, (t = { masks, below }));
  }
  return t;
}

/**
 * Finds up to `limit` solutions. Each solution is one bitmask of star columns per row.
 */
export function solve(size: number, k: number, regions: number[], limit = 2): number[][] {
  const { masks, below } = tablesFor(size, k);
  const all = (1 << size) - 1;
  const regionCount = new Array(size).fill(0);
  // Rows from r down that still contain cells of each region.
  const regionRowsFrom: number[][] = Array.from({ length: size + 1 }, () => new Array(size).fill(0));
  for (let r = size - 1; r >= 0; r--) {
    const seen = new Set<number>();
    for (let c = 0; c < size; c++) seen.add(regions[r * size + c]);
    for (let g = 0; g < size; g++) regionRowsFrom[r][g] = regionRowsFrom[r + 1][g] + (seen.has(g) ? 1 : 0);
  }
  const solutions: number[][] = [];
  const rows: number[] = [];
  const cellRegion = (r: number, c: number) => regions[r * size + c];

  // once: columns with at least one star; full: columns with k stars.
  const place = (r: number, options: number[], once: number, full: number) => {
    if (r === size) {
      if (full === all) solutions.push([...rows]);
      return;
    }
    const rowsLeft = size - r - 1;
    for (const j of options) {
      const m = masks[j];
      if (m & full) continue;
      const nextFull = k === 1 ? full | m : full | (once & m);
      const nextOnce = once | m;
      // Columns must still be able to reach k stars in the rows below.
      if (rowsLeft === 0 && nextFull !== all) continue;
      if (k === 2) {
        if (rowsLeft < 3 && nextOnce !== all) continue; // an empty column needs 2 stars, 2 rows apart
        if (rowsLeft < 2 && (m & ~nextFull) !== 0) continue; // a column starred just now needs another, 2 rows down
      }
      // Regions: no more than k stars, and each must still be fillable below.
      let ok = true;
      for (let c = 0; c < size; c++) {
        if (m & (1 << c) && ++regionCount[cellRegion(r, c)] > k) ok = false;
      }
      if (ok) {
        for (let g = 0; g < size; g++) {
          const need = k - regionCount[g];
          // At most k stars per row, so a region needs enough rows left.
          if (need > 0 && regionRowsFrom[r + 1][g] * k < need) {
            ok = false;
            break;
          }
        }
      }
      if (ok) {
        rows.push(m);
        place(r + 1, below[j], nextOnce, nextFull);
        rows.pop();
      }
      for (let c = 0; c < size; c++) if (m & (1 << c)) regionCount[cellRegion(r, c)]--;
      if (solutions.length >= limit) return;
    }
  };
  place(0, masks.map((_, j) => j), 0, 0);
  return solutions;
}

/** Counts solutions, stopping once it reaches `limit`. */
export function countSolutions(size: number, k: number, regions: number[], limit = 2): number {
  return solve(size, k, regions, limit).length;
}

/** True if region `g` stays in one piece after giving away `cell`. */
function staysConnected(size: number, regions: number[], g: number, cell: number): boolean {
  const cells = regions.flatMap((x, i) => (x === g && i !== cell ? [i] : []));
  if (cells.length === 0) return false;
  const seen = new Set([cells[0]]);
  const stack = [cells[0]];
  while (stack.length) {
    const i = stack.pop()!;
    for (const n of sideNeighbors(size, i)) {
      if (n !== cell && regions[n] === g && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  return seen.size === cells.length;
}

/**
 * Moves region borders until the puzzle has exactly one solution. Only cells
 * without one of our stars change region, so every region keeps its stars.
 *
 * Each step takes one unwanted solution and moves a border under one of its
 * extra stars: that solution then has a region with too many stars, so it no
 * longer works. A move is kept unless it lets in more solutions than before.
 */
function makeUnique(size: number, k: number, stars: boolean[], regions: number[], rng: Rng, maxSteps: number): boolean {
  const LIMIT = 12;
  let found = solve(size, k, regions, LIMIT);
  for (let step = 0; step < maxSteps && found.length > 1; step++) {
    const other = found.find((rows) => rows.some((m, r) => [...Array(size).keys()].some((c) => (m >> c) & 1 && !stars[r * size + c])))!;
    const extra: number[] = [];
    other.forEach((m, r) => {
      for (let c = 0; c < size; c++) if ((m >> c) & 1 && !stars[r * size + c]) extra.push(r * size + c);
    });
    let moved = false;
    for (const cell of shuffle(extra, rng)) {
      const from = regions[cell];
      const targets = shuffle([...new Set(sideNeighbors(size, cell).map((n) => regions[n]))].filter((g) => g !== from), rng);
      if (!targets.length || !staysConnected(size, regions, from, cell)) continue;
      for (const to of targets) {
        regions[cell] = to;
        const after = solve(size, k, regions, LIMIT);
        if (after.length <= found.length) {
          found = after;
          moved = true;
          break;
        }
        regions[cell] = from;
      }
      if (moved) break;
    }
    if (!moved) return false; // stuck: start over with new stars
  }
  return found.length === 1;
}

/** A random puzzle with exactly one solution, any difficulty. */
function anyPuzzle(size: number, k: number, rng: Rng): { stars: boolean[]; regions: number[] } {
  for (let attempt = 0; attempt < 500; attempt++) {
    const stars = randomStars(size, k, rng);
    if (!stars) continue;
    const regions = regionsAround(size, k, stars, rng);
    if (!regions) continue;
    if (makeUnique(size, k, stars, regions, rng, size * size * 2)) return { stars, regions };
  }
  throw new Error('Could not make a Star Battle puzzle');
}

/**
 * Moves region borders (never under a star) until the puzzle can be solved
 * by logic using techniques up to `tier`. Each move is kept unless it leaves
 * more cells undecided. Returns false if it doesn't get there in time.
 */
function climbTo(size: number, k: number, stars: boolean[], regions: number[], tier: Tier, rng: Rng): boolean {
  let open = logicSolve(size, k, regions, tier).open;
  for (let step = 0; step < size * size * 6 && open > 0; step++) {
    const cell = Math.floor(rng() * size * size);
    if (stars[cell]) continue;
    const from = regions[cell];
    const targets = sideNeighbors(size, cell).map((n) => regions[n]).filter((g) => g !== from);
    if (!targets.length || !staysConnected(size, regions, from, cell)) continue;
    regions[cell] = targets[Math.floor(rng() * targets.length)];
    const after = logicSolve(size, k, regions, tier).open;
    if (after <= open) open = after;
    else regions[cell] = from;
  }
  return open === 0;
}

/** Tries before settling for the closest grade found. */
const ATTEMPTS = 40;

/**
 * Makes a random puzzle with exactly one solution, graded by grade.ts. Hard
 * puzzles come from plain generation (common enough to just retry); easier
 * ones come from nudging borders until simpler techniques are enough.
 */
export function generatePuzzle(level: Level, difficulty: Difficulty = 'medium', rng: Rng = Math.random): Puzzle {
  const { size, stars: k } = LEVELS[level];
  const want = TIER_OF[difficulty];
  let best: { stars: boolean[]; regions: number[]; tier: Tier } | null = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    let stars: boolean[], regions: number[];
    if (want === 3) {
      ({ stars, regions } = anyPuzzle(size, k, rng));
    } else {
      const s = randomStars(size, k, rng);
      const r = s && regionsAround(size, k, s, rng);
      if (!s || !r || !climbTo(size, k, s, r, want, rng)) continue;
      stars = s;
      regions = r;
    }
    const tier = gradeStarBattle(size, k, regions);
    if (tier === null) continue;
    // Prefer the asked grade, then the closest below it, then anything.
    const rank = (t: Tier) => (t === want ? 0 : t < want ? want - t : 10 + t);
    if (!best || rank(tier) < rank(best.tier)) best = { stars, regions, tier };
    if (tier === want) break;
  }
  if (!best) {
    const { stars, regions } = anyPuzzle(size, k, rng);
    return { size, stars: k, regions, solution: stars, difficulty: 'hard' };
  }
  return { size, stars: k, regions: best.regions, solution: best.stars, difficulty: DIFFICULTY_OF[best.tier] };
}

export type Mark = 'empty' | 'dot' | 'star';

/** Which cells break a rule, given the player's marks. */
export function findMistakes(puzzle: Puzzle, marks: Mark[]): Set<number> {
  const { size, stars: k, regions } = puzzle;
  const bad = new Set<number>();
  const starAt = (r: number, c: number) => r >= 0 && r < size && c >= 0 && c < size && marks[r * size + c] === 'star';
  const groups = new Map<string, number[]>();
  for (let i = 0; i < size * size; i++) {
    if (marks[i] !== 'star') continue;
    const r = Math.floor(i / size), c = i % size;
    // Touching another star, even diagonally.
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if ((dr || dc) && starAt(r + dr, c + dc)) bad.add(i);
      }
    }
    for (const key of [`r${r}`, `c${c}`, `g${regions[i]}`]) {
      let list = groups.get(key);
      if (!list) groups.set(key, (list = []));
      list.push(i);
    }
  }
  // Too many stars in a row, column or region.
  for (const list of groups.values()) if (list.length > k) list.forEach((i) => bad.add(i));
  return bad;
}

/** Solved when every row, column and region has exactly k stars and none touch. */
export function isSolved(puzzle: Puzzle, marks: Mark[]): boolean {
  const { size, stars: k, regions } = puzzle;
  const rows = new Array(size).fill(0), cols = new Array(size).fill(0), regs = new Array(size).fill(0);
  for (let i = 0; i < size * size; i++) {
    if (marks[i] !== 'star') continue;
    rows[Math.floor(i / size)]++;
    cols[i % size]++;
    regs[regions[i]]++;
  }
  const exact = (counts: number[]) => counts.every((n) => n === k);
  return exact(rows) && exact(cols) && exact(regs) && findMistakes(puzzle, marks).size === 0;
}
