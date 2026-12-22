// Paw Trail: every square but the last has an arrow. Starting from square 1
// (the cat), make one trail through every square: each step goes to any
// square in the direction of the current square's arrow, at any distance.
// Some squares show their place on the trail. The trail ends at the fish.

export type Level = 'small' | 'medium' | 'large';

export const LEVELS: Record<Level, { label: string; size: number }> = {
  small: { label: '4×4', size: 4 },
  medium: { label: '5×5', size: 5 },
  large: { label: '6×6', size: 6 },
};

/** The 8 directions, clockwise from up: [row step, column step]. */
export const DIRS: [number, number][] = [
  [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1],
];

export interface Puzzle {
  size: number;
  /** Arrow per square (DIRS index), or -1 for the last square. */
  arrows: number[];
  /** Trail number (1-based) shown on a square, or 0. */
  given: number[];
  /** The squares in trail order. */
  trail: number[];
  difficulty: Difficulty;
}

import { logicSolve } from './grade';

type Rng = () => number;

/** Squares an arrow at `i` pointing `d` can lead to, nearest first. */
export function along(size: number, i: number, d: number): number[] {
  if (d < 0) return [];
  const [dr, dc] = DIRS[d];
  const out: number[] = [];
  for (let r = Math.floor(i / size) + dr, c = (i % size) + dc; r >= 0 && r < size && c >= 0 && c < size; r += dr, c += dc) {
    out.push(r * size + c);
  }
  return out;
}

/** The DIRS index from `a` to `b`, if they share a row, column or diagonal. */
export function dirBetween(size: number, a: number, b: number): number {
  const dr = Math.floor(b / size) - Math.floor(a / size), dc = (b % size) - (a % size);
  if (a === b || (dr && dc && Math.abs(dr) !== Math.abs(dc))) return -1;
  return DIRS.findIndex(([r, c]) => r === Math.sign(dr) && c === Math.sign(dc));
}

/** A random trail through every square, each step along a straight or diagonal line. */
function randomTrail(size: number, rng: Rng): number[] | null {
  const n = size * size;
  const lines = Array.from({ length: n }, (_, i) =>
    [...Array(n).keys()].filter((j) => dirBetween(size, i, j) >= 0),
  );
  const used = new Array(n).fill(false);
  const trail: number[] = [];
  let budget = 20000;
  const free = (j: number) => lines[j].filter((k) => !used[k]).length;
  const walk = (i: number): boolean => {
    if (--budget < 0) return false;
    used[i] = true;
    trail.push(i);
    if (trail.length === n) return true;
    // Fewest onward moves first (with a little randomness), so the walk doesn't strand squares.
    const next = lines[i]
      .filter((j) => !used[j])
      .map((j) => [j, free(j) + rng() * 1.5] as const)
      .sort((x, y) => x[1] - y[1]);
    for (const [j] of next) if (walk(j)) return true;
    used[i] = false;
    trail.pop();
    return false;
  };
  return walk(Math.floor(rng() * n)) ? trail : null;
}

/**
 * Counts trails (up to `limit`) that fit the arrows and given numbers. The
 * start is the square numbered 1 and the end is the square with no arrow.
 */
export function countTrails(size: number, arrows: number[], given: number[], limit = 2): number {
  const n = size * size;
  const start = given.indexOf(1);
  const end = arrows.indexOf(-1);
  const at = new Array(n + 1).fill(-1); // trail number -> square
  given.forEach((k, i) => k && (at[k] = i));
  const succ = arrows.map((d, i) => along(size, i, d));
  const pred: number[][] = Array.from({ length: n }, () => []);
  succ.forEach((js, i) => js.forEach((j) => pred[j].push(i)));
  const used = new Array(n).fill(false);
  let found = 0;

  const deadEnd = (cur: number): boolean => {
    // Every square still to visit needs a way in, and (but the end) a way out.
    for (let u = 0; u < n; u++) {
      if (used[u]) continue;
      if (!pred[u].some((p) => p === cur || !used[p])) return true;
      if (u !== end && !succ[u].some((s) => !used[s])) return true;
    }
    return false;
  };

  const walk = (i: number, k: number) => {
    if (found >= limit) return;
    if (k === n) {
      if (i === end) found++;
      return;
    }
    if (deadEnd(i)) return;
    const forced = at[k + 1];
    for (const j of succ[i]) {
      if (used[j] || (forced >= 0 && j !== forced) || (given[j] && given[j] !== k + 1)) continue;
      used[j] = true;
      walk(j, k + 1);
      used[j] = false;
      if (found >= limit) return;
    }
  };
  if (start < 0 || end < 0) return 0;
  used[start] = true;
  walk(start, 1);
  return found;
}

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const TIER: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };
const BY_TIER: Difficulty[] = ['easy', 'medium', 'hard'];

/** How hard a puzzle is: the tier of reasoning it needs, or null if logic can't finish it. */
export function gradePawTrail(size: number, arrows: number[], given: number[]): Difficulty | null {
  const r = logicSolve(size, arrows, given, 3);
  return r.solved ? BY_TIER[r.tier - 1] : null;
}

function shuffle<T>(xs: T[], rng: Rng): T[] {
  for (let k = xs.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [xs[k], xs[j]] = [xs[j], xs[k]];
  }
  return xs;
}

function attempt(size: number, tier: number, rng: Rng): Omit<Puzzle, 'difficulty'> {
  const n = size * size;
  let trail: number[] | null = null;
  while (!trail) trail = randomTrail(size, rng);
  const arrows = new Array(n).fill(-1);
  for (let k = 0; k + 1 < n; k++) arrows[trail[k]] = dirBetween(size, trail[k], trail[k + 1]);
  const given = new Array(n).fill(0);
  given[trail[0]] = 1;
  given[trail[n - 1]] = n;
  const place = new Array(n);
  trail.forEach((i, k) => (place[i] = k));
  // Show numbers where the reasoning got stuck until it solves at this tier...
  for (;;) {
    const r = logicSolve(size, arrows, given, tier);
    if (r.solved) break;
    const open = trail.filter((i) => !given[i] && (r.links.next[i] === -1 || r.links.prev[i] === -1));
    const pick = open.length ? open : trail.filter((i) => !given[i]);
    const i = pick[Math.floor(rng() * pick.length)];
    given[i] = place[i] + 1;
  }
  // ...then hide any it can do without.
  for (const i of shuffle(trail.slice(1, -1).filter((i) => given[i]), rng)) {
    given[i] = 0;
    if (!logicSolve(size, arrows, given, tier).solved) given[i] = place[i] + 1;
  }
  return { size, arrows, given, trail };
}

const ATTEMPTS = 300;

export function generate(level: Level, difficulty: Difficulty = 'medium', rng: Rng = Math.random): Puzzle {
  const { size } = LEVELS[level];
  let fallback: Puzzle | null = null;
  for (let a = 0; a < ATTEMPTS; a++) {
    const p = attempt(size, TIER[difficulty], rng);
    const grade = gradePawTrail(size, p.arrows, p.given)!;
    if (grade === difficulty) return { ...p, difficulty };
    // Keep the closest miss.
    if (!fallback || Math.abs(TIER[grade] - TIER[difficulty]) < Math.abs(TIER[fallback.difficulty] - TIER[difficulty])) {
      fallback = { ...p, difficulty: grade };
    }
  }
  return fallback!;
}
