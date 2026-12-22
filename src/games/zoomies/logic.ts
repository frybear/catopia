// Zoomies: a board of bendy arrows. Tap one and it zooms off the board in the
// direction its head points, its body following the head's track, unless
// another arrow sits anywhere in front of the head. Clear the board.
//
// Puzzles are built backwards: each new arrow's path ahead must be clear of
// the arrows already placed. Removing them in reverse order then always
// works, so every board can be cleared (and since taking an arrow away never
// blocks another, any arrow that's free now stays free).

export type Dir = 0 | 1 | 2 | 3; // up, right, down, left
export const DR = [-1, 0, 1, 0];
export const DC = [0, 1, 0, -1];

export interface Arrow {
  id: number;
  /** Cells from tail to head. */
  cells: number[];
  /** The way the head points (and the arrow moves). */
  dir: Dir;
}

export type Level = 'small' | 'medium' | 'large' | 'huge' | 'giant' | 'g22' | 'g26' | 'g30';

/**
 * Board sizes. `easy` and `hard` are the most and fewest clearing rounds
 * (see `rounds`) a board of that grade may take; anything between is medium.
 */
export const LEVELS: Record<Level, { label: string; size: number; maxLength: number; easy: number; hard: number }> = {
  small: { label: '6×6', size: 6, maxLength: 4, easy: 2, hard: 5 },
  medium: { label: '8×8', size: 8, maxLength: 5, easy: 3, hard: 6 },
  large: { label: '11×11', size: 11, maxLength: 6, easy: 3, hard: 7 },
  huge: { label: '14×14', size: 14, maxLength: 7, easy: 4, hard: 9 },
  giant: { label: '18×18', size: 18, maxLength: 8, easy: 4, hard: 11 },
  g22: { label: '22×22', size: 22, maxLength: 9, easy: 5, hard: 11 },
  g26: { label: '26×26', size: 26, maxLength: 10, easy: 5, hard: 12 },
  g30: { label: '30×30', size: 30, maxLength: 10, easy: 6, hard: 12 },
};

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/** How boards of each grade are steered while they're made (see `attempt`). */
const STEER: Record<Difficulty, { bias: number; choices: number }> = {
  easy: { bias: -1, choices: 6 },
  medium: { bias: 1, choices: 2 },
  hard: { bias: 1, choices: 16 },
};

export const HEARTS = 3;

type Rng = () => number;

/** The cells in front of `cell` going `dir`, up to the edge. */
export function ray(size: number, cell: number, dir: Dir): number[] {
  const out: number[] = [];
  let r = Math.floor(cell / size) + DR[dir], c = (cell % size) + DC[dir];
  while (r >= 0 && r < size && c >= 0 && c < size) {
    out.push(r * size + c);
    r += DR[dir];
    c += DC[dir];
  }
  return out;
}

function step(size: number, cell: number, dir: Dir): number | null {
  const r = Math.floor(cell / size) + DR[dir], c = (cell % size) + DC[dir];
  return r >= 0 && r < size && c >= 0 && c < size ? r * size + c : null;
}

/** Fewest squares (as a share of the board) a board may leave empty; sparser boards are made again. */
export const MIN_COVERAGE = 0.7;

/**
 * How many rounds it takes to clear a board if every free arrow goes at
 * once each round: the length of the longest chain of arrows waiting on
 * each other.
 */
export function rounds(size: number, arrows: Arrow[]): number {
  let left = arrows, count = 0;
  while (left.length) {
    const free = new Set(freeArrows(size, left));
    left = left.filter((a) => !free.has(a));
    count++;
  }
  return count;
}

export function gradeZoomies(level: Level, arrows: Arrow[]): Difficulty {
  const { size, easy, hard } = LEVELS[level];
  const r = rounds(size, arrows);
  return r <= easy ? 'easy' : r >= hard ? 'hard' : 'medium';
}

export interface Board {
  arrows: Arrow[];
  difficulty: Difficulty;
}

const ORDER: Difficulty[] = ['easy', 'medium', 'hard'];

export function generate(level: Level, difficulty: Difficulty = 'medium', rng: Rng = Math.random): Board {
  const n = LEVELS[level].size ** 2;
  const { bias, choices } = STEER[difficulty];
  let best: Board | null = null;
  for (let tries = 1; tries <= 40; tries++) {
    const arrows = attempt(level, rng, bias, choices);
    const filled = arrows.reduce((sum, a) => sum + a.cells.length, 0);
    if (filled < n * MIN_COVERAGE && tries < 40) continue;
    const board = { arrows, difficulty: gradeZoomies(level, arrows) };
    if (board.difficulty === difficulty) return board;
    const off = (b: Board) => Math.abs(ORDER.indexOf(b.difficulty) - ORDER.indexOf(difficulty));
    if (!best || off(board) < off(best)) best = board;
  }
  return best!;
}

/**
 * Places arrows one at a time. With `choices` above 1 it finds that many
 * spots for each arrow and keeps the one whose chain of arrows it holds up
 * (it blocks one, which blocks another...) is longest (`bias` 1) or
 * shortest (`bias` -1).
 */
function attempt(level: Level, rng: Rng, bias: number, choices: number): Arrow[] {
  const { size, maxLength } = LEVELS[level];
  const n = size * size;
  const owner = new Int32Array(n).fill(-1);
  const arrows: Arrow[] = [];
  /** Arrows whose path ahead crosses each cell. */
  const crossing: number[][] = Array.from({ length: n }, () => []);
  /** Longest chain of arrows each arrow holds up, itself included. */
  const chain: number[] = [];
  let pending: { cells: number[]; dir: Dir; ahead: number[]; score: number }[] = [];
  const place = () => {
    const best = pending.reduce((a, b) => (b.score * bias > a.score * bias ? b : a));
    pending = [];
    const id = arrows.length;
    for (const i of best.cells) {
      owner[i] = id;
      // Swap-remove the cell from the empty list.
      const at = emptyAt[i], last = empty.pop()!;
      if (last !== i) {
        empty[at] = last;
        emptyAt[last] = at;
      }
    }
    for (const i of best.ahead) crossing[i].push(id);
    chain.push(best.score);
    arrows.push({ id, cells: best.cells.reverse(), dir: best.dir });
  };
  // Heads are drawn from the empty cells; give up after a long run of misses.
  const empty = [...Array(n).keys()];
  const emptyAt = [...Array(n).keys()];
  let misses = 0;
  for (let attempt = 0; attempt < n * 60 * choices && empty.length && misses < 300 * choices; attempt++) {
    const head = empty[Math.floor(rng() * empty.length)];
    misses++;
    const dir = Math.floor(rng() * 4) as Dir;
    const ahead = ray(size, head, dir);
    if (ahead.some((i) => owner[i] !== -1)) continue;
    const front = new Set(ahead);
    // The cell behind the head is the start of the body.
    const neck = step(size, head, ((dir + 2) % 4) as Dir);
    if (neck === null || owner[neck] !== -1) continue;
    const cells = [head, neck];
    const want = 2 + Math.floor(rng() * (maxLength - 1));
    while (cells.length < want) {
      const last = cells[cells.length - 1];
      const options = ([0, 1, 2, 3] as Dir[])
        .map((d) => step(size, last, d))
        .filter((j): j is number => j !== null && owner[j] === -1 && !cells.includes(j) && !front.has(j));
      if (!options.length) break;
      cells.push(options[Math.floor(rng() * options.length)]);
    }
    let held = 0;
    for (const i of cells) for (const a of crossing[i]) held = Math.max(held, chain[a]);
    pending.push({ cells, dir, ahead, score: held + 1 });
    misses = 0;
    if (pending.length >= choices) place();
  }
  if (pending.length) place();
  fillPockets(size, maxLength + 3, arrows, owner, crossing, rng);
  return arrows;
}

/** Which arrow owns each cell (-1 for none), among the arrows still on the board. */
export function ownerMap(size: number, arrows: Arrow[]): Int32Array {
  const owner = new Int32Array(size * size).fill(-1);
  for (const a of arrows) for (const i of a.cells) owner[i] = a.id;
  return owner;
}

/** The first arrow in front of this one's head, or null if it can zoom off. */
export function blocker(size: number, arrow: Arrow, owner: Int32Array): { id: number; distance: number } | null {
  const ahead = ray(size, arrow.cells[arrow.cells.length - 1], arrow.dir);
  for (let k = 0; k < ahead.length; k++) {
    const o = owner[ahead[k]];
    if (o !== -1 && o !== arrow.id) return { id: o, distance: k };
  }
  return null;
}

/** Arrows that can zoom off right now. */
export function freeArrows(size: number, arrows: Arrow[]): Arrow[] {
  const owner = ownerMap(size, arrows);
  return arrows.filter((a) => !blocker(size, a, owner));
}

export interface ZoomiesHint {
  /** An arrow that can go now. */
  arrow: Arrow;
  /** Arrows that can go once it has (and couldn't before). */
  frees: Arrow[];
  /** How many arrows can go right now. */
  freeCount: number;
}

/**
 * A free arrow to send, preferring one that opens the way for others: on
 * boards with long chains, that's the arrow worth finding.
 */
export function zoomiesHint(size: number, arrows: Arrow[], rng: Rng = Math.random): ZoomiesHint | null {
  const free = freeArrows(size, arrows);
  if (!free.length) return null;
  const freeIds = new Set(free.map((a) => a.id));
  const options = free.map((arrow) => {
    const after = freeArrows(size, arrows.filter((a) => a !== arrow));
    return { arrow, frees: after.filter((a) => !freeIds.has(a.id)), freeCount: free.length };
  });
  const most = Math.max(...options.map((o) => o.frees.length));
  const top = options.filter((o) => o.frees.length === most);
  return top[Math.floor(rng() * top.length)];
}

/**
 * Grows arrows' tails into empty cells that no new head could reach. A cell
 * can join arrow A's tail if no arrow placed after A has its path through
 * it, and it isn't in A's own path: then every arrow that waits on A still
 * gets cleared in order. Arrows are stored head-last, so the tail is cells[0].
 */
function fillPockets(size: number, cap: number, arrows: Arrow[], owner: Int32Array, crossing: number[][], rng: Rng) {
  const n = size * size;
  for (let changed = true; changed; ) {
    changed = false;
    const empty = [...Array(n).keys()].filter((i) => owner[i] === -1);
    for (let k = empty.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1));
      [empty[k], empty[j]] = [empty[j], empty[k]];
    }
    for (const c of empty) {
      // Neighbouring cells that are the tail of their arrow.
      const tails = ([0, 1, 2, 3] as Dir[])
        .map((d) => step(size, c, d))
        .filter((j): j is number => j !== null && owner[j] !== -1 && arrows[owner[j]].cells[0] === j)
        .map((j) => arrows[owner[j]])
        .filter((a) => a.cells.length < cap && crossing[c].every((x) => x < a.id));
      if (!tails.length) continue;
      const a = tails[Math.floor(rng() * tails.length)];
      a.cells.unshift(c);
      owner[c] = a.id;
      changed = true;
    }
  }
}
