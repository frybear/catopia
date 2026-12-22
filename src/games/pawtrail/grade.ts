// Solving Paw Trail the way a person would, to grade puzzles (and to know
// that a puzzle has only one answer: every step here is forced).
//
// Tier 1: a square with only one place it can go, or only one square that
//   can lead into it, gets linked. Loops are ruled out, numbers carry along
//   linked runs, and a run hanging off a known number must fit into numbers
//   no other square has.
// Tier 2: trying a link and seeing it go wrong within a few forced links.
// Tier 3: the same, following the forced links as far as they go.

import { along } from './logic';

export interface Links {
  next: number[];
  prev: number[];
}

/** Why a link can't be made. Numbers are trail numbers. */
export type Reason =
  | { code: 'out-taken' | 'in-taken' | 'start' | 'end' | 'banned' | 'loop' }
  | { code: 'numbers'; a: number; b: number }
  | { code: 'past-end'; len: number; a: number }
  | { code: 'before-start'; len: number; b: number }
  | { code: 'clash'; len: number; from: number; x: number };

export type Runs = ReturnType<typeof runsOf>;

/** Per square: the run it's in and where, plus that run's numbering if it has a shown number. */
function runsOf(n: number, links: Links, given: number[]) {
  const head = new Array(n).fill(-1), index = new Array(n).fill(0), length = new Array(n).fill(0);
  const base = new Array(n).fill(0); // trail number of the run's first square, or 0
  for (let h = 0; h < n; h++) {
    if (links.prev[h] !== -1) continue;
    const run: number[] = [];
    for (let i = h; i !== -1; i = links.next[i]) run.push(i);
    const k = run.findIndex((i) => given[i]);
    const b = k >= 0 ? given[run[k]] - k : 0;
    run.forEach((i, j) => {
      head[i] = h;
      index[i] = j;
      length[i] = run.length;
      base[i] = b;
    });
  }
  const number = (i: number) => (base[i] ? base[i] + index[i] : 0);
  const taken = new Set<number>();
  for (let i = 0; i < n; i++) if (base[i]) taken.add(base[i] + index[i]);
  return { head, index, length, number, taken };
}

/** `banned` holds links (as "i>j") already ruled out by trying them. */
export function makeContext(size: number, arrows: number[], given: number[], banned = new Set<string>()) {
  const n = size * size;
  const succ = arrows.map((d, i) => along(size, i, d));
  const pred: number[][] = Array.from({ length: n }, () => []);
  succ.forEach((js, i) => js.forEach((j) => pred[j].push(i)));
  const start = given.indexOf(1);
  const end = arrows.indexOf(-1);

  /** Why i → j can't be a link, or null if it still could be. */
  const why = (links: Links, runs: Runs, i: number, j: number): Reason | null => {
    if (links.next[i] !== -1) return { code: 'out-taken' };
    if (links.prev[j] !== -1) return { code: 'in-taken' };
    if (j === start) return { code: 'start' };
    if (i === end) return { code: 'end' };
    if (banned.has(`${i}>${j}`)) return { code: 'banned' };
    if (runs.head[i] === runs.head[j]) return { code: 'loop' };
    const a = runs.number(i), b = runs.number(j);
    if (a && b) return b === a + 1 ? null : { code: 'numbers', a, b };
    // The run that has no number yet would take the numbers next to the one that does.
    if (a) {
      const len = runs.length[j];
      if (a + len > n) return { code: 'past-end', len, a };
      for (let x = a + 1; x <= a + len; x++) if (runs.taken.has(x)) return { code: 'clash', len, from: a + 1, x };
    } else if (b) {
      const len = runs.length[i];
      if (b - len < 1) return { code: 'before-start', len, b };
      for (let x = b - len; x < b; x++) if (runs.taken.has(x)) return { code: 'clash', len, from: b - len, x };
    }
    return null;
  };
  /** Whether i → j could still be a link. */
  const allowed = (links: Links, runs: Runs, i: number, j: number): boolean => why(links, runs, i, j) === null;

  /** A square with nowhere left to go, or nothing left leading in, if there is one. */
  const brokenAt = (links: Links): { i: number; side: 'out' | 'in' } | null => {
    const runs = runsOf(n, links, given);
    for (let i = 0; i < n; i++) {
      if (links.next[i] === -1 && i !== end && !succ[i].some((j) => allowed(links, runs, i, j))) return { i, side: 'out' };
      if (links.prev[i] === -1 && i !== start && !pred[i].some((q) => allowed(links, runs, q, i))) return { i, side: 'in' };
    }
    return null;
  };

  /**
   * One forced link at this tier, 'stuck' if none, or 'broken' if some square
   * has nowhere left to go (or nothing left leading in).
   */
  const forced = (links: Links): [number, number] | 'stuck' | 'broken' => {
    const runs = runsOf(n, links, given);
    let found: [number, number] | null = null;
    for (let i = 0; i < n; i++) {
      if (links.next[i] === -1 && i !== end) {
        const out = succ[i].filter((j) => allowed(links, runs, i, j));
        if (!out.length) return 'broken';
        if (out.length === 1) found ??= [i, out[0]];
      }
      if (links.prev[i] === -1 && i !== start) {
        const into = pred[i].filter((p) => allowed(links, runs, p, i));
        if (!into.length) return 'broken';
        if (into.length === 1) found ??= [into[0], i];
      }
    }
    return found ?? 'stuck';
  };

  const link = (links: Links, i: number, j: number) => {
    links.next[i] = j;
    links.prev[j] = i;
  };
  const copy = (links: Links): Links => ({ next: [...links.next], prev: [...links.prev] });
  const done = (links: Links) => links.next.filter((j) => j !== -1).length === n - 1;

  /** Makes up to `limit` forced links. False if that breaks something. */
  const run = (links: Links, limit = Infinity): boolean => {
    for (let k = 0; k < limit; k++) {
      if (done(links)) return true;
      const f = forced(links);
      if (f === 'broken') return false;
      if (f === 'stuck') return true;
      link(links, f[0], f[1]);
    }
    return forced(links) !== 'broken';
  };

  /** Rules out (bans) one link that breaks within `depth` forced links. False if there's none. */
  const trial = (links: Links, depth: number): boolean => {
    const runs = runsOf(n, links, given);
    for (let i = 0; i < n; i++) {
      if (links.next[i] !== -1 || i === end) continue;
      for (const j of succ[i]) {
        if (!allowed(links, runs, i, j)) continue;
        const t = copy(links);
        link(t, i, j);
        if (!run(t, depth)) {
          banned.add(`${i}>${j}`);
          return true;
        }
      }
    }
    return false;
  };

  return { n, succ, pred, start, end, why, allowed, brokenAt, forced, link, copy, done, run, trial, runsOf: (l: Links) => runsOf(n, l, given) };
}

/** How many forced links a tier-2 trial follows. */
const SHORT = 3;

/**
 * Solves using nothing past `maxTier`. Returns whether it found the whole
 * trail, the highest tier it needed, and the links it made.
 */
export function logicSolve(size: number, arrows: number[], given: number[], maxTier = 3) {
  const ctx = makeContext(size, arrows, given);
  const links: Links = { next: new Array(ctx.n).fill(-1), prev: new Array(ctx.n).fill(-1) };
  let tier = 1;
  for (;;) {
    if (ctx.done(links)) return { solved: true, tier, links };
    const f = ctx.forced(links);
    if (f === 'broken') return { solved: false, tier, links };
    if (Array.isArray(f)) {
      ctx.link(links, f[0], f[1]);
      continue;
    }
    if (maxTier >= 2 && ctx.trial(links, SHORT)) {
      tier = Math.max(tier, 2);
      continue;
    }
    if (maxTier >= 3 && ctx.trial(links, Infinity)) {
      tier = 3;
      continue;
    }
    return { solved: false, tier, links };
  }
}
