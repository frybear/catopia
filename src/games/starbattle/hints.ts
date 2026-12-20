// Hints: from the player's marks, find the easiest next deduction and say
// why it works.
//
// Order of checks:
//  1. a star that isn't in the solution, or a dot on a square that needs one,
//  2. a row, column or region with just enough room left for its stars,
//  3. squares where a star would leave some row, column or region no room,
//  4. regions squeezed into as many rows or columns (and the reverse),
//  5. "a star here soon breaks the puzzle".
//
// Squares next to a star, squares in a full row, column or region, and
// squares earlier hints ruled out (`known`) count as empty even if the
// player hasn't dotted them.

import { REGION_COLORS } from './colors';
import { EMPTY, UNKNOWN, basic, findSqueeze, fits, makeBoard, star, tally, upToMedium, type Board } from './grade';
import type { Mark, Puzzle } from './logic';

export interface StarHint {
  /** wrong: a mark to fix. star: place a star. empty: dot these squares. reveal: a star of the answer. */
  kind: 'wrong' | 'star' | 'empty' | 'reveal';
  text: string;
  /** Squares that explain the hint. */
  focus: number[];
  /** Squares the hint is about. */
  targets: number[];
}

const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

function joinAnd(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Units are rows, then columns, then regions. */
function unitName(b: Board, regions: number[], u: number): string {
  if (u < b.size) return `row ${u + 1}`;
  if (u < 2 * b.size) return `column ${u - b.size + 1}`;
  const g = u - 2 * b.size;
  return `the ${REGION_COLORS[g % REGION_COLORS.length].name} region`;
}

/** "rows 2 and 3", "the pink and teal regions". */
function unitsName(b: Board, regions: number[], us: number[]): string {
  if (us.length === 1) return unitName(b, regions, us[0]);
  if (us[0] < b.size) return `rows ${joinAnd(us.map((u) => String(u + 1)))}`;
  if (us[0] < 2 * b.size) return `columns ${joinAnd(us.map((u) => String(u - b.size + 1)))}`;
  return `the ${joinAnd(us.map((u) => REGION_COLORS[(u - 2 * b.size) % REGION_COLORS.length].name))} regions`;
}

const possessive = (t: string) => (t.endsWith('s') ? `${t}’` : `${t}’s`);
const starsWord = (n: number) => (n === 1 ? 'one star' : `${n} stars`);

export function starHint(puzzle: Puzzle, marks: Mark[], known: ArrayLike<boolean>): StarHint {
  const { size, stars: k, regions, solution } = puzzle;
  const b = makeBoard(size, k, regions);
  const name = (u: number) => unitName(b, regions, u);

  // 1. Mistakes.
  const badStar = marks.findIndex((m, i) => m === 'star' && !solution[i]);
  if (badStar >= 0) {
    const touching = b.around[badStar].find((j) => marks[j] === 'star');
    let text = "This star isn't part of the solution.";
    if (touching !== undefined) text = 'This star touches another star, and stars can’t touch, not even diagonally.';
    else {
      const crowded = b.unitsOf[badStar].find((u) => b.units[u].filter((j) => marks[j] === 'star').length > k);
      if (crowded !== undefined) text = `${cap(name(crowded))} has too many stars: it only gets ${starsWord(k)}.`;
    }
    return { kind: 'wrong', text, focus: touching !== undefined ? [touching] : [], targets: [badStar] };
  }
  const badDot = marks.findIndex((m, i) => m === 'dot' && solution[i]);
  if (badDot >= 0) {
    return { kind: 'wrong', text: 'This dot is on a square that needs a star.', focus: [], targets: [badDot] };
  }

  // The board as a person sees it.
  const st = new Int8Array(size * size);
  for (let i = 0; i < st.length; i++) if (marks[i] === 'dot' || known[i]) st[i] = EMPTY;
  for (let i = 0; i < st.length; i++) if (marks[i] === 'star') star(b, st, i);
  for (const unit of b.units) {
    const { stars, open } = tally(st, unit);
    if (stars === k) for (const i of open) st[i] = EMPTY;
  }

  // 2. Just enough room left.
  for (let u = 0; u < b.units.length; u++) {
    const { stars, open } = tally(st, b.units[u]);
    const need = k - stars;
    if (need <= 0 || open.length !== need) continue;
    const more = stars ? ' more' : '';
    const text =
      need === 1
        ? `${cap(name(u))} needs one${more} star, and the ringed square is the only one left where it can go. The others are dotted, touch a star, or are in a row, column or region that's already full.`
        : `${cap(name(u))} needs ${need}${more} stars and has exactly ${need} squares left that could hold them, and they don’t touch.`;
    return { kind: 'star', text, focus: b.units[u], targets: open };
  }

  // 3. No room: group the squares by the unit they'd squeeze out.
  const info = b.units.map((unit) => tally(st, unit));
  const crowding = new Map<number, number[]>();
  for (let i = 0; i < st.length; i++) {
    if (st[i] !== UNKNOWN) continue;
    for (const u of b.nearby[i]) {
      const need = k - info[u].stars - (b.unitsOf[i].includes(u) ? 1 : 0);
      if (need > 0 && !fits(size, info[u].open, i, need)) {
        crowding.set(u, [...(crowding.get(u) ?? []), i]);
        break;
      }
    }
  }
  if (crowding.size) {
    const [u, cells] = [...crowding].sort((x, y) => y[1].length - x[1].length)[0];
    const need = k - info[u].stars;
    const what = need === 1 ? 'its star' : `its ${need} stars`;
    const which = cells.length === 1 ? 'the ringed square' : 'any of the ringed squares';
    const text = `A star on ${which} would rule out the squares around it, leaving ${name(u)} without room for ${what}. So ${cells.length === 1 ? 'it' : 'they'} can't have a star.`;
    return { kind: 'empty', text, focus: info[u].open, targets: cells };
  }

  // 4. Squeezes, small to big.
  for (const [lo, hi] of [
    [1, 2],
    [3, 4],
  ]) {
    const sq = findSqueeze(b, st, lo, hi);
    if (!sq || sq === 'dead') continue;
    const inner = unitsName(b, regions, sq.inner), outer = unitsName(b, regions, sq.outer);
    const needIn = sq.inner.reduce((n, u) => n + k - info[u].stars, 0);
    const plural = sq.outer.length > 1;
    const text = `Every square still open in ${inner} is inside ${outer}. ${cap(inner)} ${sq.inner.length > 1 ? 'need' : 'needs'} ${starsWord(needIn)}, which is all ${outer} ${plural ? 'have' : 'has'} left to give. So ${possessive(outer)} stars all go in ${inner}, and the rest of ${outer} can't have stars.`;
    return { kind: 'empty', text, focus: sq.inner.flatMap((u) => info[u].open), targets: sq.empties };
  }

  // 5. What-ifs.
  for (let i = 0; i < st.length; i++) {
    if (st[i] !== UNKNOWN) continue;
    const copy = st.slice();
    if (!star(b, copy, i) || !upToMedium(b, copy)) {
      return {
        kind: 'empty',
        text: 'Suppose the ringed square had a star. Following that through with the simpler steps soon leaves a row, column or region with no room for its stars. So it can’t have a star.',
        focus: [],
        targets: [i],
      };
    }
  }

  // Nothing found: show a star of the answer.
  basic(b, st);
  const cell = solution.findIndex((s, i) => s && marks[i] !== 'star');
  return {
    kind: 'reveal',
    text: "I couldn't find a simple next step from here, so here's one star of the answer.",
    focus: [],
    targets: [cell],
  };
}


