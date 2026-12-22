// Hints for Paw Trail: the next link a person could work out, and why.
//
// In order: a link that's wrong; a square with only one place it can go (or
// only one square that can lead into it), saying what rules out the rest;
// and, when that's stuck, "suppose it went there" trials.

import { makeContext, type Links, type Reason, type Runs } from './grade';
import type { Puzzle } from './logic';

const GLYPHS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

export interface PawHint {
  kind: 'wrong' | 'place' | 'ruleout' | 'reveal';
  text: string;
  /** The link the hint is about: [from, to]. */
  link: [number, number];
  /** Other squares the reasoning uses. */
  focus: number[];
  /** For trials: the supposed link, then the links it forces, in order. */
  chain?: [number, number][];
  /** For trials: the square left with nowhere to go (or nothing leading in). */
  stranded?: number;
}

/** How many forced links a short trial follows (as in grading). */
const SHORT = 3;

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function list(items: string[]): string {
  if (items.length < 2) return items[0] ?? '';
  return `${items.slice(0, -1).join('; ')}; and ${items[items.length - 1]}`;
}

export function pawHint(p: Puzzle, next: number[], banned: Set<string>): PawHint {
  const { size, arrows, given, trail } = p;
  const n = size * size;
  const right = new Array(n).fill(-1);
  for (let k = 0; k + 1 < n; k++) right[trail[k]] = trail[k + 1];
  const ctx = makeContext(size, arrows, given, banned);

  const name = (i: number, runs: Runs) => {
    if (i === ctx.end) return 'the fish';
    if (i === ctx.start) return 'the cat';
    const at = `row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`;
    const num = runs.number(i);
    return num ? `square ${num} (${at})` : `the ${GLYPHS[arrows[i]]} in ${at}`;
  };

  // 1. A wrong link, preferably one whose numbers visibly clash.
  const wrong = next.flatMap((j, i) => (j !== -1 && j !== right[i] ? [i] : []));
  if (wrong.length) {
    const mine: Links = { next: [...next], prev: new Array(n).fill(-1) };
    next.forEach((j, i) => j !== -1 && (mine.prev[j] = i));
    for (const i of wrong) {
      // Walk the run this link is in and look for a shown number that disagrees.
      let h = i;
      while (mine.prev[h] !== -1 && mine.prev[h] !== i) h = mine.prev[h];
      const run: number[] = [];
      for (let x = h; x !== -1 && run.length <= n; x = mine.next[x]) run.push(x);
      const shown = run.map((x, k) => [x, k] as const).filter(([x]) => given[x]);
      if (shown.length < 2) continue;
      const [x0, k0] = shown[0];
      const clash = shown.find(([x, k]) => given[x] - k !== given[x0] - k0);
      if (!clash) continue;
      const [x1, k1] = clash;
      const steps = k1 - k0;
      return {
        kind: 'wrong',
        link: [i, next[i]],
        focus: [x0, x1],
        text: `Square ${given[x0]} and square ${given[x1]} are ${steps} step${steps === 1 ? '' : 's'} apart along your links, but their numbers are ${given[x1] - given[x0]} apart, so a link between them is wrong. This one doesn't belong.`,
      };
    }
    const i = wrong[0];
    return {
      kind: 'wrong',
      link: [i, next[i]],
      focus: [],
      text: `The ringed link doesn't belong: that square doesn't go there in the trail.`,
    };
  }

  const links: Links = { next: [...next], prev: new Array(n).fill(-1) };
  next.forEach((j, i) => j !== -1 && (links.prev[j] = i));
  const runs = ctx.runsOf(links);

  const outWhy = (r: Reason, x: number): string => {
    switch (r.code) {
      case 'in-taken': return `${name(x, runs)} already has a square leading into it`;
      case 'start': return `the cat's square is where the trail starts`;
      case 'loop': return `${name(x, runs)} is in the same linked run, so going there would make a loop`;
      case 'numbers': return `${name(x, runs)} isn't ${r.a + 1}`;
      case 'past-end': return `${name(x, runs)} starts a run of ${r.len} squares, which would go past square ${n}`;
      case 'clash': return `${name(x, runs)} starts a run of ${r.len} squares, which would need numbers ${r.from}–${r.from + r.len - 1}, but ${r.x} is already taken`;
      case 'banned': return `going to ${name(x, runs)} is crossed out (an earlier hint ruled it out)`;
      default: return `${name(x, runs)} can't come next`;
    }
  };
  const inWhy = (r: Reason, x: number): string => {
    switch (r.code) {
      case 'out-taken': return `${name(x, runs)} already goes somewhere else`;
      case 'end': return `the fish is where the trail ends`;
      case 'loop': return `${name(x, runs)} is in the same linked run, so it would make a loop`;
      case 'numbers': return `${name(x, runs)} isn't ${r.b - 1}`;
      case 'before-start': return `${name(x, runs)} ends a run of ${r.len} squares, which would have to start before square 1`;
      case 'clash': return `${name(x, runs)} ends a run of ${r.len} squares, which would need numbers ${r.from}–${r.from + r.len - 1}, but ${r.x} is already taken`;
      case 'banned': return `coming from ${name(x, runs)} is crossed out (an earlier hint ruled it out)`;
      default: return `${name(x, runs)} can't come before it`;
    }
  };

  // 2. Forced links, simplest explanation first.
  let best: PawHint | null = null, cost = Infinity;
  for (let i = 0; i < n; i++) {
    if (links.next[i] === -1 && i !== ctx.end) {
      const ok = ctx.succ[i].filter((j) => ctx.allowed(links, runs, i, j));
      if (ok.length === 1) {
        const others = ctx.succ[i].filter((j) => j !== ok[0]);
        const c = others.length;
        if (c < cost) {
          cost = c;
          const j = ok[0];
          best = {
            kind: 'place',
            link: [i, j],
            focus: others,
            text: c === 0
              ? `${cap(name(i, runs))} points at only one square, so it must go to ${name(j, runs)}.`
              : `${cap(name(i, runs))} can only go to ${name(j, runs)}. Its arrow also points at ${c === 1 ? 'one other square' : `${c} other squares`}, but ${list(others.map((x) => outWhy(ctx.why(links, runs, i, x)!, x)))}.`,
          };
        }
      }
    }
    if (links.prev[i] === -1 && i !== ctx.start) {
      const ok = ctx.pred[i].filter((q) => ctx.allowed(links, runs, q, i));
      if (ok.length === 1) {
        const others = ctx.pred[i].filter((q) => q !== ok[0]);
        const c = others.length + 0.5; // a little harder to spot than the other way round
        if (c < cost) {
          cost = c;
          const q = ok[0];
          best = {
            kind: 'place',
            link: [q, i],
            focus: others,
            text: others.length === 0
              ? `Only one arrow points at ${name(i, runs)}, so the trail must come to it from ${name(q, runs)}.`
              : `The trail must reach ${name(i, runs)} from ${name(q, runs)}. ${others.length === 1 ? 'One other square points' : `${others.length} other squares point`} at it, but ${list(others.map((x) => inWhy(ctx.why(links, runs, x, i)!, x)))}.`,
          };
        }
      }
    }
  }
  if (best) return best;

  // 3. Trials: suppose a link, make the links that are then forced, and see a square get stranded.
  for (const depth of [SHORT, Infinity]) {
    let pick: { hint: PawHint; cost: number } | null = null;
    for (let i = 0; i < n; i++) {
      if (links.next[i] !== -1 || i === ctx.end) continue;
      const ok = ctx.succ[i].filter((j) => ctx.allowed(links, runs, i, j));
      for (const j of ok) {
        // Make the supposed link, then the forced ones, noting each, until something breaks.
        const t = ctx.copy(links);
        ctx.link(t, i, j);
        const chain: [number, number][] = [[i, j]];
        let broken = false;
        for (let k = 0; k <= depth && !ctx.done(t); k++) {
          const f = ctx.forced(t);
          if (f === 'broken') broken = true;
          if (!Array.isArray(f) || k === depth) break;
          ctx.link(t, f[0], f[1]);
          chain.push(f);
        }
        if (!broken) continue;
        const broke = ctx.brokenAt(t);
        if (!broke) continue;
        const made = chain.length - 1;
        const rest = ok.filter((x) => x !== j);
        // Shorter chains are easier to check; a trial that settles a link is worth a little more.
        const cost = made - (rest.length === 1 ? 0.5 : 0);
        if (pick && pick.cost <= cost) continue;
        const where =
          broke.i === ctx.end
            ? 'the fish'
            : broke.i === ctx.start
              ? 'the cat'
              : `the ${GLYPHS[arrows[broke.i]]} in row ${Math.floor(broke.i / size) + 1}, column ${(broke.i % size) + 1}`;
        const what = broke.side === 'out' ? `${where} would have nowhere left to go` : `nothing would be left to lead into ${where}`;
        const then =
          made === 0
            ? 'Then'
            : made === 1
              ? 'Then one more link is forced (dotted link 2), and after it'
              : `Then ${made} more links are forced (dotted links 2–${made + 1}), and after them`;
        const lead = `Suppose ${name(i, runs)} went to ${name(j, runs)} (dotted link 1). ${then} ${what}. So it can't go there.`;
        pick = {
          cost,
          hint:
            rest.length === 1
              ? { kind: 'place', link: [i, rest[0]], focus: [], chain, stranded: broke.i, text: `${lead} That leaves ${name(rest[0], runs)} as the only place it can go.` }
              : { kind: 'ruleout', link: [i, j], focus: [], chain, stranded: broke.i, text: lead },
        };
      }
    }
    if (pick) return pick.hint;
  }

  // Shouldn't happen with a logic-solvable puzzle, but just in case.
  const k = trail.findIndex((x, k) => k + 1 < n && links.next[x] === -1);
  const [a, b] = [trail[k], trail[k + 1]];
  return { kind: 'reveal', link: [a, b], focus: [], text: `This one's tricky: ${name(a, runs)} goes to ${name(b, runs)}.` };
}
