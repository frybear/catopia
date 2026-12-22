// Hints for Pointers: the next thing a person could work out, and why.
//
// In order: an arrow that's wrong; an arrow every other direction of which a
// number rules out; directions a number rules out (kept as notes); and, when
// the counting rules alone are stuck, "suppose it pointed this way" trials.

import { counts, slotsFor, type Puzzle } from './logic';

export const DIR_WORDS = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'];
export const DIR_GLYPHS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

export interface PointersHint {
  kind: 'wrong' | 'place' | 'ruleout' | 'reveal';
  text: string;
  /** The ring squares the hint is about. */
  targets: number[];
  /** For 'place' and 'reveal': the direction (DIRS index) to put at targets[0]. */
  dir?: number;
  /** For 'ruleout': [ring square, direction] pairs it rules out. */
  removals?: [number, number][];
  /** Number squares the reasoning uses. */
  focus: number[];
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const dirName = (d: number) => `${DIR_GLYPHS[d]} (${DIR_WORDS[d]})`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function list(items: string[], last = 'and'): string {
  if (items.length < 2) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;
}

export function slotName(size: number, k: number): string {
  const { r, c } = slotsFor(size)[k];
  if (r === -1) return `the arrow above column ${c + 1}`;
  if (r === size) return `the arrow below column ${c + 1}`;
  if (c === -1) return `the arrow left of row ${r + 1}`;
  return `the arrow right of row ${r + 1}`;
}

function squareName(p: Puzzle, i: number): string {
  return `the ${p.numbers[i]} in row ${Math.floor(i / p.size) + 1}, column ${(i % p.size) + 1}`;
}

/**
 * The next hint. `arrows` are the player's (DIRS index or -1); `known[k]` is a
 * bit mask over slot k's options that earlier hints haven't ruled out.
 */
export function pointersHint(p: Puzzle, arrows: number[], known: number[]): PointersHint {
  const { size, numbers, solution } = p;
  const slots = slotsFor(size);
  const n = size * size;
  const bit = (k: number, d: number) => 1 << slots[k].options.indexOf(d);

  // 1. A wrong arrow, preferably one that overfills a number.
  const wrong = arrows.flatMap((d, k) => (d >= 0 && d !== solution[k] ? [k] : []));
  if (wrong.length) {
    const now = counts(size, arrows);
    for (let i = 0; i < n; i++) {
      if (now[i] <= numbers[i]) continue;
      const k = wrong.find((k) => slots[k].hits[slots[k].options.indexOf(arrows[k])].includes(i));
      if (k === undefined) continue;
      return {
        kind: 'wrong',
        targets: [k],
        focus: [i],
        text: `${cap(squareName(p, i))} has ${plural(now[i], 'arrow')} pointing at it, one more than it wants, so one of them is wrong: ${slotName(size, k)} shouldn't point ${DIR_WORDS[arrows[k]]}.`,
      };
    }
    const k = wrong[0];
    return {
      kind: 'wrong',
      targets: [k],
      focus: [],
      text: `${cap(slotName(size, k))} shouldn't point ${DIR_WORDS[arrows[k]]}: that doesn't fit the rest of the numbers.`,
    };
  }

  // What the player can see: their arrows, and directions earlier hints ruled out.
  const dom = slots.map((s, k) => (arrows[k] >= 0 ? bit(k, arrows[k]) : known[k] || (1 << s.options.length) - 1));
  const decided = (k: number) => !(dom[k] & (dom[k] - 1));
  const hits = (k: number, o: number, i: number) => slots[k].hits[o].includes(i);
  // For each number: arrows already pointing at it, and undecided arrows that still could.
  const have = new Array(n).fill(0);
  const could: number[][] = Array.from({ length: n }, () => []);
  slots.forEach((s, k) => {
    const seen = new Set<number>();
    s.options.forEach((_, o) => {
      if (!(dom[k] & (1 << o))) return;
      for (const i of s.hits[o]) {
        if (decided(k)) have[i]++;
        else seen.add(i);
      }
    });
    for (const i of seen) could[i].push(k);
  });

  // 2. One step of counting: a full number takes no more arrows, and a number
  // that needs every arrow that can still reach it gets them all.
  interface Out { k: number; o: number; i: number; why: 'full' | 'needs' }
  const byNumber: Out[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    if (!could[i].length) continue;
    const why = have[i] === numbers[i] ? 'full' : have[i] + could[i].length === numbers[i] ? 'needs' : null;
    if (!why) continue;
    for (const k of could[i]) {
      slots[k].options.forEach((_, o) => {
        if (dom[k] & (1 << o) && hits(k, o, i) === (why === 'full')) byNumber[i].push({ k, o, i, why });
      });
    }
  }
  const numberRule = (i: number) =>
    byNumber[i][0].why === 'full'
      ? numbers[i] === 0
        ? `${squareName(p, i)} wants no arrows`
        : `${squareName(p, i)} already has ${numbers[i] === 1 ? 'its arrow' : `its ${numbers[i]} arrows`}`
      : `${squareName(p, i)} needs ${plural(numbers[i] - have[i], have[i] ? 'more arrow' : 'arrow')}, and only ${could[i].length} can still reach it`;

  // An arrow left with one direction: say which numbers rule out the others.
  let place: PointersHint | null = null, cost = Infinity;
  slots.forEach((s, k) => {
    if (decided(k)) return;
    const outs = byNumber.flatMap((xs) => xs.filter((x) => x.k === k));
    if (!outs.length) return;
    const gone = new Set(outs.map((x) => x.o));
    const left = s.options.filter((_, o) => dom[k] & (1 << o) && !gone.has(o));
    const focus = [...new Set(outs.map((x) => x.i))];
    if (left.length !== 1 || focus.length >= cost) return;
    cost = focus.length;
    const parts = focus.map((i) => {
      const dirs = list([...new Set(outs.filter((x) => x.i === i).map((x) => DIR_WORDS[s.options[x.o]]))], 'or');
      return byNumber[i][0].why === 'full'
        ? `pointing ${dirs} would aim at ${squareName(p, i)}, which ${numbers[i] === 0 ? 'wants no arrows' : `already has ${numbers[i] === 1 ? 'its arrow' : `its ${numbers[i]} arrows`}`}`
        : `${numberRule(i)}, so this arrow must point at it`;
    });
    place = {
      kind: 'place',
      targets: [k],
      dir: left[0],
      focus,
      text: `${parts.map(cap).join('. ')}. That leaves ${slotName(size, k)} only one way to point: ${dirName(left[0])}.`,
    };
  });
  if (place) return place;

  // Otherwise the number that rules out the most directions at once.
  let bestI = -1;
  for (let i = 0; i < n; i++) if (byNumber[i].length > (bestI < 0 ? 0 : byNumber[bestI].length)) bestI = i;
  if (bestI >= 0) {
    const outs = byNumber[bestI];
    const ks = [...new Set(outs.map((x) => x.k))];
    const what =
      outs[0].why === 'full'
        ? numbers[bestI] === 0
          ? `so nothing may point at it`
          : `so no other arrow may point at it`
        : `so every one of them must point at it`;
    const who = ks.length === 1 ? slotName(size, ks[0]) : `the ${ks.length} ringed arrows`;
    const verb = outs[0].why === 'full' ? `can't point that way` : `can't point anywhere else`;
    return {
      kind: 'ruleout',
      targets: ks,
      focus: [bestI],
      removals: outs.map((x) => [x.k, slots[x.k].options[x.o]]),
      text: `${cap(numberRule(bestI))}, ${what}: ${who} ${verb}. The faint arrows show where they still could point.`,
    };
  }

  // 3. Trials: suppose an arrow points one way, reason on, and see something break.
  const trialHint = (k: number, o: number, broke: Break, deeper: boolean): PointersHint => {
    const d = slots[k].options[o];
    const left = slots[k].options.filter((_, x) => x !== o && dom[k] & (1 << x));
    const what =
      'slot' in broke
        ? `${slotName(size, broke.slot)} would have no way left to point`
        : `${squareName(p, broke.i)} ${broke.over ? 'would end up with too many arrows' : "couldn't get enough arrows"}`;
    const focus = 'slot' in broke ? [] : [broke.i];
    const how = deeper ? 'Following the counts from there, and trying arrows the same way,' : 'Following the counts from there,';
    const lead = `Suppose ${slotName(size, k)} pointed ${dirName(d)}. ${how} ${what}.`;
    if (left.length === 1) {
      return { kind: 'place', targets: [k], dir: left[0], focus, text: `${lead} So it must point ${dirName(left[0])}.` };
    }
    return { kind: 'ruleout', targets: [k], removals: [[k, d]], focus, text: `${lead} So it can't point ${DIR_WORDS[d]}.` };
  };
  const open: [number, number][] = [];
  slots.forEach((s, k) => !decided(k) && s.options.forEach((_, o) => dom[k] & (1 << o) && open.push([k, o])));
  for (const depth of [4, Infinity]) {
    for (const [k, o] of open) {
      const t = [...dom];
      t[k] = 1 << o;
      const broke = follow(p, t, depth);
      if (broke) return trialHint(k, o, broke, false);
    }
  }
  for (const [k, o] of open) {
    const t = [...dom];
    t[k] = 1 << o;
    const broke = followWithTrials(p, t);
    if (broke) return trialHint(k, o, broke, true);
  }

  // Shouldn't happen with a logic-solvable puzzle, but just in case.
  const k = arrows.findIndex((d) => d < 0);
  return { kind: 'reveal', targets: [k], dir: solution[k], focus: [], text: `This one's tricky: ${slotName(size, k)} points ${dirName(solution[k])}.` };
}

/** `follow`, plus ruling out directions that `follow` breaks on, until something breaks or nothing changes. */
function followWithTrials(p: Puzzle, dom: number[]): Break | null {
  const slots = slotsFor(p.size);
  for (;;) {
    const broke = follow(p, dom, Infinity);
    if (broke) return broke;
    let changed = false;
    slots.forEach((s, k) => {
      if (!(dom[k] & (dom[k] - 1))) return;
      s.options.forEach((_, o) => {
        if (!(dom[k] & (1 << o))) return;
        const t = [...dom];
        t[k] = 1 << o;
        if (follow(p, t, Infinity)) {
          dom[k] &= ~(1 << o);
          changed = true;
        }
      });
    });
    if (!changed) return null;
  }
}

/**
 * Applies the counting rules (counting arrows that point at a number
 * whichever way they go) up to `depth` rounds. Returns the number that
 * breaks, or null if none does.
 */
type Break = { i: number; over: boolean } | { slot: number };

function follow(p: Puzzle, dom: number[], depth: number): Break | null {
  const { size, numbers } = p;
  const slots = slotsFor(size);
  const n = size * size;
  for (let round = 0; round < depth; round++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let sure = 0, maybe = 0;
      const reach: [number, number][] = [];
      slots.forEach((s, k) => {
        let m = 0;
        s.hits.forEach((cells, o) => cells.includes(i) && (m |= 1 << o));
        if (!(m & dom[k])) return;
        reach.push([k, m]);
        maybe++;
        if ((dom[k] & m) === dom[k]) sure++;
      });
      if (sure > numbers[i]) return { i, over: true };
      if (maybe < numbers[i]) return { i, over: false };
      for (const [k, m] of reach) {
        if ((dom[k] & m) === dom[k]) continue;
        if (sure === numbers[i]) dom[k] &= ~m;
        else if (maybe === numbers[i]) dom[k] &= m;
        else continue;
        changed = true;
      }
    }
    const stuck = dom.findIndex((m) => m === 0);
    if (stuck >= 0) return { slot: stuck };
    if (!changed) return null;
  }
  return null;
}
