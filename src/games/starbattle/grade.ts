// Grades a Star Battle by solving it the way a person would: always with the
// easiest technique that still makes progress, never by guessing. The grade is
// the hardest tier the solve needed.
//
//  1 (easy)    a star rules out its neighbors; a full row, column or region
//              rules out the rest; one with just enough room left is all
//              stars; a cell can't be a star if that would leave a row,
//              column or region without room for its stars
//  2 (medium)  one or two regions squeezed into as many rows or columns (or
//              the other way round) clear the rest of those rows or columns
//  3 (hard)    the same squeeze with three or four units, and "a star here
//              would quickly break the puzzle"
//
// Each step only rules out what no solution allows, so a solve that finishes
// also proves the puzzle has exactly one solution.

export type Tier = 1 | 2 | 3;

export const UNKNOWN = 0, STAR = 1, EMPTY = 2;

export interface Board {
  size: number;
  k: number;
  /** Rows, then columns, then regions. */
  units: number[][];
  unitsOf: number[][];
  /** The up-to-8 touching cells of each cell. */
  around: number[][];
  /** Units containing the cell or one of its touching cells. */
  nearby: number[][];
}

export function makeBoard(size: number, k: number, regions: number[]): Board {
  const n = size * size;
  const units: number[][] = [];
  for (let r = 0; r < size; r++) units.push([...Array(size).keys()].map((c) => r * size + c));
  for (let c = 0; c < size; c++) units.push([...Array(size).keys()].map((r) => r * size + c));
  for (let g = 0; g < size; g++) units.push([...Array(n).keys()].filter((i) => regions[i] === g));
  const unitsOf: number[][] = Array.from({ length: n }, () => []);
  units.forEach((u, ui) => u.forEach((i) => unitsOf[i].push(ui)));
  const around = Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / size), c = i % size;
    const out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if ((dr || dc) && rr >= 0 && rr < size && cc >= 0 && cc < size) out.push(rr * size + cc);
      }
    }
    return out;
  });
  const nearby = around.map((cells, i) => [...new Set([i, ...cells].flatMap((j) => unitsOf[j]))]);
  return { size, k, units, unitsOf, around, nearby };
}

/** 0 = contradiction, 1 = nothing found, 2 = progress. */
type Step = 0 | 1 | 2;

export function star(b: Board, st: Int8Array, i: number): boolean {
  if (st[i] === EMPTY) return false;
  st[i] = STAR;
  for (const j of b.around[i]) {
    if (st[j] === STAR) return false;
    st[j] = EMPTY;
  }
  return true;
}

/** Stars placed and cells still open in a unit. */
export function tally(st: Int8Array, unit: number[]) {
  let stars = 0;
  const open: number[] = [];
  for (const i of unit) {
    if (st[i] === STAR) stars++;
    else if (st[i] === UNKNOWN) open.push(i);
  }
  return { stars, open };
}

/** Tier 1, repeated until nothing changes. False on a contradiction. */
export function basic(b: Board, st: Int8Array): boolean {
  for (let changed = true; changed; ) {
    changed = false;
    for (const unit of b.units) {
      const { stars, open } = tally(st, unit);
      const need = b.k - stars;
      if (need < 0 || open.length < need) return false;
      if (!open.length) continue;
      if (need === 0) {
        for (const i of open) st[i] = EMPTY;
        changed = true;
      } else if (open.length === need) {
        for (const i of open) if (!star(b, st, i)) return false;
        changed = true;
      }
    }
  }
  return true;
}

/** True if stars on cells `a` and `b` would touch (or be the same cell). */
const touch = (size: number, a: number, b: number) =>
  Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1 && Math.abs((a % size) - (b % size)) <= 1;

/** True if `need` (at most 2) non-touching stars fit among `cells`, none touching `blocker`. */
export function fits(size: number, cells: number[], blocker: number, need: number): boolean {
  const left = cells.filter((j) => !touch(size, j, blocker));
  if (need <= 1) return left.length >= need;
  for (let x = 0; x < left.length; x++) {
    for (let y = x + 1; y < left.length; y++) if (!touch(size, left[x], left[y])) return true;
  }
  return false;
}

/**
 * A cell can't be a star if a star there (with its neighbors ruled out) would
 * leave a nearby row, column or region without room for the stars it needs.
 * Everything found in one pass is applied together.
 */
function noRoom(b: Board, st: Int8Array): Step {
  const info = b.units.map((u) => tally(st, u));
  const out: number[] = [];
  for (let i = 0; i < st.length; i++) {
    if (st[i] !== UNKNOWN) continue;
    for (const u of b.nearby[i]) {
      const need = b.k - info[u].stars - (b.unitsOf[i].includes(u) ? 1 : 0);
      if (need > 0 && !fits(b.size, info[u].open, i, need)) {
        out.push(i);
        break;
      }
    }
  }
  for (const i of out) st[i] = EMPTY;
  return out.length ? 2 : 1;
}

export interface Squeeze {
  /** The units squeezed in (all of one kind). */
  inner: number[];
  /** The units they fit inside (all of another kind). */
  outer: number[];
  /** Cells of the outer units, outside the inner ones: these can't be stars. */
  empties: number[];
}

/**
 * If the open cells of n units all lie inside n units of another kind, and
 * both sets still need the same number of stars, those stars are all in the
 * first set: the rest of the second set is empty. Returns 'dead' if the
 * board can't work out.
 */
export function findSqueeze(b: Board, st: Int8Array, minN: number, maxN: number): Squeeze | 'dead' | null {
  const { size, k } = b;
  const rows = [...Array(size).keys()];
  const cols = rows.map((x) => size + x);
  const regs = rows.map((x) => 2 * size + x);
  const rowOf = (i: number) => Math.floor(i / size);
  const colOf = (i: number) => size + (i % size);
  const regionOf = (i: number) => b.unitsOf[i][2];
  const info = b.units.map((u) => tally(st, u));
  const need = (ui: number) => k - info[ui].stars;

  const pairs: [number[], (i: number) => number][] = [
    [regs, rowOf],
    [regs, colOf],
    [rows, regionOf],
    [cols, regionOf],
  ];
  for (const [family, otherOf] of pairs) {
    const live = family.filter((u) => info[u].open.length && need(u) > 0);
    for (let n = minN; n <= maxN; n++) {
      const pick = (start: number, chosen: number[]): Squeeze | 'dead' | null => {
        if (chosen.length === n) {
          const inside = new Set<number>();
          let needIn = 0;
          for (const u of chosen) {
            needIn += need(u);
            for (const i of info[u].open) inside.add(i);
          }
          const touched = new Set([...inside].map(otherOf));
          if (touched.size > n) return null;
          let needOut = 0;
          for (const t of touched) needOut += need(t);
          if (needIn > needOut) return 'dead';
          if (needIn < needOut) return null;
          const empties: number[] = [];
          for (const t of touched) for (const i of info[t].open) if (!inside.has(i)) empties.push(i);
          return empties.length ? { inner: [...chosen], outer: [...touched], empties } : null;
        }
        for (let x = start; x < live.length; x++) {
          chosen.push(live[x]);
          const r = pick(x + 1, chosen);
          chosen.pop();
          if (r) return r;
        }
        return null;
      };
      const r = pick(0, []);
      if (r) return r;
    }
  }
  return null;
}

function squeeze(b: Board, st: Int8Array, minN: number, maxN: number): Step {
  const r = findSqueeze(b, st, minN, maxN);
  if (r === 'dead') return 0;
  if (!r) return 1;
  for (const i of r.empties) st[i] = EMPTY;
  return 2;
}

/** Tier 1 until nothing changes. False on a contradiction. */
function easy(b: Board, st: Int8Array): boolean {
  for (;;) {
    if (!basic(b, st)) return false;
    if (noRoom(b, st) === 1) return true;
  }
}

/** Tiers 1 and 2 together, until nothing changes. False on a contradiction. */
export function upToMedium(b: Board, st: Int8Array): boolean {
  for (;;) {
    if (!easy(b, st)) return false;
    const r = squeeze(b, st, 1, 2);
    if (r === 0) return false;
    if (r === 1) return true;
  }
}

/** Rules out a star wherever placing one breaks the puzzle under tiers 1 and 2. */
function trial(b: Board, st: Int8Array): Step {
  const out: number[] = [];
  for (let i = 0; i < st.length; i++) {
    if (st[i] !== UNKNOWN) continue;
    const copy = st.slice();
    if (!star(b, copy, i) || !upToMedium(b, copy)) out.push(i);
  }
  for (const i of out) st[i] = EMPTY;
  return out.length ? 2 : 1;
}

export interface LogicResult {
  solved: boolean;
  tier: Tier;
  /** True for each star found (only complete when solved). */
  stars: boolean[];
  /** Cells still undecided when the solve stopped. */
  open: number;
}

export function logicSolve(size: number, k: number, regions: number[], maxTier: Tier = 3): LogicResult {
  const b = makeBoard(size, k, regions);
  const st = new Int8Array(size * size);
  let tier: Tier = 1;
  const done = (solved: boolean): LogicResult => ({
    solved,
    tier,
    stars: Array.from(st, (s) => s === STAR),
    open: st.reduce((n, s) => n + (s === UNKNOWN ? 1 : 0), 0),
  });

  const techniques: [Tier, () => Step][] = [
    [2, () => squeeze(b, st, 1, 2)],
    [3, () => squeeze(b, st, 3, 4)],
    [3, () => trial(b, st)],
  ];
  if (!easy(b, st)) return done(false);
  for (;;) {
    if (!st.includes(UNKNOWN)) {
      const ok = b.units.every((u) => tally(st, u).stars === k);
      return done(ok);
    }
    let progressed = false;
    for (const [t, technique] of techniques) {
      if (t > maxTier) break;
      const r = technique();
      if (r === 0 || (r === 2 && !easy(b, st))) return done(false);
      if (r === 2) {
        if (t > tier) tier = t;
        progressed = true;
        break;
      }
    }
    if (!progressed) return done(false);
  }
}

/** The tier a puzzle needs, or null if these techniques can't solve it. */
export function gradeStarBattle(size: number, k: number, regions: number[]): Tier | null {
  const r = logicSolve(size, k, regions, 3);
  return r.solved ? r.tier : null;
}
