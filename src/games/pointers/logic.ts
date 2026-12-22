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

/**
 * Finds up to `limit` answers (as DIRS indexes per slot). `fixed[k]` is a
 * given arrow, or -1.
 */
export function solve(size: number, numbers: number[], fixed: number[], limit = 2): number[][] {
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
  const start = slots.map((s, k) => (fixed[k] >= 0 ? 1 << s.options.indexOf(fixed[k]) : all[k]));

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
    }
    return true;
  };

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
      out.push(dom.map((m, k) => slots[k].options[31 - Math.clz32(m)]));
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
  search(start);
  return out;
}

export interface Puzzle {
  size: number;
  numbers: number[];
  /** Given arrows per slot (DIRS index), or -1. */
  given: number[];
  solution: number[];
}

type Rng = () => number;

export function generate(level: Level, rng: Rng = Math.random): Puzzle {
  const { size } = LEVELS[level];
  const slots = slotsFor(size);
  const solution = slots.map((s) => s.options[Math.floor(rng() * s.options.length)]);
  const numbers = counts(size, solution);
  const given = new Array(slots.length).fill(-1);
  for (;;) {
    const found = solve(size, numbers, given, 2);
    if (found.length === 1) break;
    // Give one arrow where another answer differs.
    const other = found.find((f) => f.some((d, k) => d !== solution[k]))!;
    const differ = other.flatMap((d, k) => (d !== solution[k] ? [k] : []));
    const k = differ[Math.floor(rng() * differ.length)];
    given[k] = solution[k];
  }
  // Drop givens that turned out not to be needed.
  for (let k = 0; k < given.length; k++) {
    if (given[k] < 0) continue;
    const d = given[k];
    given[k] = -1;
    if (solve(size, numbers, given, 2).length !== 1) given[k] = d;
  }
  return { size, numbers, given, solution };
}
