// Pointers: an N×N grid of numbers with a ring of empty squares around it
// (no corners). Put an arrow in every ring square, pointing into the grid,
// straight or diagonally. Each number says how many arrows point at its
// square, from any distance.
//
// Puzzles are made from random arrows. If the numbers allow more than one
// answer, some arrows are given until only one is left.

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

/** A ring square: where it is (row/column, -1 or size for the ring) and the directions it may point. */
export interface Slot {
  r: number;
  c: number;
  /** Indexes into DIRS that point into the grid. */
  options: number[];
  /** For each option, the grid squares the arrow points at. */
  hits: number[][];
}

const slotCache = new Map<number, Slot[]>();

/** Ring squares, clockwise from the top-left. */
export function slotsFor(size: number): Slot[] {
  let slots = slotCache.get(size);
  if (slots) return slots;
  const spots: [number, number][] = [];
  for (let c = 0; c < size; c++) spots.push([-1, c]);
  for (let r = 0; r < size; r++) spots.push([r, size]);
  for (let c = size - 1; c >= 0; c--) spots.push([size, c]);
  for (let r = size - 1; r >= 0; r--) spots.push([r, -1]);
  slots = spots.map(([r, c]) => {
    const options: number[] = [], hits: number[][] = [];
    DIRS.forEach(([dr, dc], d) => {
      const cells: number[] = [];
      for (let rr = r + dr, cc = c + dc; rr >= 0 && rr < size && cc >= 0 && cc < size; rr += dr, cc += dc) {
        cells.push(rr * size + cc);
      }
      if (cells.length) {
        options.push(d);
        hits.push(cells);
      }
    });
    return { r, c, options, hits };
  });
  slotCache.set(size, slots);
  return slots;
}

/** How many arrows point at each grid square. `arrows[k]` is a DIRS index, or -1 for none. */
export function counts(size: number, arrows: number[]): number[] {
  const slots = slotsFor(size);
  const out = new Array(size * size).fill(0);
  arrows.forEach((d, k) => {
    const o = slots[k].options.indexOf(d);
    if (o >= 0) for (const i of slots[k].hits[o]) out[i]++;
  });
  return out;
}

/** Per-square bookkeeping for one puzzle's numbers, shared by the solvers. */
function context(size: number, numbers: number[]) {
  const slots = slotsFor(size);
  const n = size * size;
  // For each grid square, which slots can point at it, and with which options (bit masks).
  const reach: [number, number][][] = Array.from({ length: n }, () => []);
  slots.forEach((s, k) => {
    const masks = new Map<number, number>();
    s.hits.forEach((cells, o) => cells.forEach((i) => masks.set(i, (masks.get(i) ?? 0) | (1 << o))));
    for (const [i, m] of masks) reach[i].push([k, m]);
  });
  const all = slots.map((s) => (1 << s.options.length) - 1);
  const domains = (fixed: number[]) =>
    slots.map((s, k) => (fixed[k] >= 0 ? 1 << s.options.indexOf(fixed[k]) : all[k]));

  /**
   * The counting rules, until nothing changes: a number that already has
   * enough arrows takes no more, and a number that needs every arrow that
   * can still reach it gets them all. False if a number can't be met.
   */
  const propagate = (dom: number[]): boolean => {
    for (let changed = true; changed; ) {
      changed = false;
      for (let i = 0; i < n; i++) {
        let sure = 0, maybe = 0;
        for (const [k, m] of reach[i]) {
          if ((dom[k] & m) === dom[k]) sure++; // every option left hits it
          if (dom[k] & m) maybe++;
        }
        if (sure > numbers[i] || maybe < numbers[i]) return false;
        if (sure === numbers[i] && maybe > sure) {
          // Full: no more arrows may point here.
          for (const [k, m] of reach[i]) {
            if ((dom[k] & m) !== dom[k] && dom[k] & m) {
              dom[k] &= ~m;
              changed = true;
            }
          }
        } else if (maybe === numbers[i] && maybe > sure) {
          // Every arrow that can point here must.
          for (const [k, m] of reach[i]) {
            if (dom[k] & m && (dom[k] & m) !== dom[k]) {
              dom[k] &= m;
              changed = true;
            }
          }
        }
      }
      if (dom.some((m) => m === 0)) return false;
    }
    return true;
  };
  const decided = (dom: number[]) => dom.every((m) => (m & (m - 1)) === 0);
  const answer = (dom: number[]) => dom.map((m, k) => slots[k].options[31 - Math.clz32(m)]);
  return { slots, propagate, domains, decided, answer };
}

/**
 * Finds up to `limit` answers (as DIRS indexes per slot). `fixed[k]` is a
 * given arrow, or -1.
 */
export function solve(size: number, numbers: number[], fixed: number[], limit = 2): number[][] {
  const { propagate, domains, answer } = context(size, numbers);
  const out: number[][] = [];
  const search = (dom: number[]) => {
    if (out.length >= limit || !propagate(dom)) return;
    let pick = -1, fewest = 9;
    dom.forEach((m, k) => {
      const bits = (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);
      if (bits > 1 && bits < fewest) {
        fewest = bits;
        pick = k;
      }
    });
    if (pick === -1) {
      out.push(answer(dom));
      return;
    }
    for (let o = 0; o < 3; o++) {
      if (!(dom[pick] & (1 << o))) continue;
      const next = [...dom];
      next[pick] = 1 << o;
      search(next);
      if (out.length >= limit) return;
    }
  };
  search(domains(fixed));
  return out;
}

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const BY_TIER: Difficulty[] = ['easy', 'medium', 'hard'];
const TIER: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

/**
 * Solves by reasoning a person could follow, using nothing past `maxTier`:
 * 1. the counting rules;
 * 2. trying one arrow direction and seeing the counting rules break;
 * 3. the same, but following up with tier-2 reasoning before giving up on it.
 * Returns whether it got the whole answer and the highest tier it needed.
 */
export function logicSolve(size: number, numbers: number[], fixed: number[], maxTier = 3) {
  const { propagate, domains, decided } = context(size, numbers);
  const dom = domains(fixed);
  let tier = 1;
  // Try each open option under `inner` reasoning; drop the ones that fail.
  const trial = (d: number[], inner: (d: number[]) => boolean): boolean => {
    for (let k = 0; k < d.length; k++) {
      if (!(d[k] & (d[k] - 1))) continue;
      for (let o = 0; o < 3; o++) {
        if (!(d[k] & (1 << o))) continue;
        const t = [...d];
        t[k] = 1 << o;
        if (!inner(t)) {
          d[k] &= ~(1 << o);
          return true;
        }
      }
    }
    return false;
  };
  const tier2 = (d: number[]): boolean => {
    for (;;) {
      if (!propagate(d)) return false;
      if (decided(d) || !trial(d, propagate)) return true;
    }
  };
  for (;;) {
    if (!propagate(dom)) return { solved: false, tier, dom };
    if (decided(dom)) return { solved: true, tier, dom };
    if (maxTier >= 2 && trial(dom, propagate)) {
      tier = Math.max(tier, 2);
      continue;
    }
    if (maxTier >= 3 && trial(dom, tier2)) {
      tier = 3;
      continue;
    }
    return { solved: false, tier, dom };
  }
}

export interface Puzzle {
  size: number;
  numbers: number[];
  /** Given arrows per slot (DIRS index), or -1. */
  given: number[];
  solution: number[];
  difficulty: Difficulty;
}

type Rng = () => number;

/** How hard a puzzle is: the tier of reasoning it needs. */
export function gradePointers(size: number, numbers: number[], given: number[]): Difficulty | null {
  const r = logicSolve(size, numbers, given, 3);
  return r.solved ? BY_TIER[r.tier - 1] : null;
}

function attempt(size: number, tier: number, rng: Rng) {
  const slots = slotsFor(size);
  const solution = slots.map((s) => s.options[Math.floor(rng() * s.options.length)]);
  const numbers = counts(size, solution);
  const given = new Array(slots.length).fill(-1);
  // Give arrows (where the reasoning got stuck) until it solves at this tier...
  for (;;) {
    const r = logicSolve(size, numbers, given, tier);
    if (r.solved) break;
    const open = r.dom.flatMap((m, k) => (m & (m - 1) ? [k] : []));
    const k = open.length ? open[Math.floor(rng() * open.length)] : given.indexOf(-1);
    given[k] = solution[k];
  }
  // ...then take away any it can do without.
  const order = given.flatMap((d, k) => (d >= 0 ? [k] : []));
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [order[k], order[j]] = [order[j], order[k]];
  }
  for (const k of order) {
    given[k] = -1;
    if (!logicSolve(size, numbers, given, tier).solved) given[k] = solution[k];
  }
  return { size, numbers, given, solution };
}

const ATTEMPTS = 600;

export function generate(level: Level, difficulty: Difficulty = 'medium', rng: Rng = Math.random): Puzzle {
  const { size } = LEVELS[level];
  const tier = TIER[difficulty];
  let fallback: Puzzle | null = null;
  for (let a = 0; a < ATTEMPTS; a++) {
    const p = { ...attempt(size, tier, rng), difficulty };
    const grade = gradePointers(size, p.numbers, p.given);
    if (grade === difficulty) return p;
    // Keep the closest miss (a puzzle that came out easier than asked).
    fallback ??= p;
  }
  return { ...fallback!, difficulty: gradePointers(size, fallback!.numbers, fallback!.given)! };
}
