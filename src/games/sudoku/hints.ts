// Hints: from where the player is now, find the easiest next deduction and
// say why it works, in plain words.
//
// Order of checks:
//  1. a digit the player entered that isn't in the solution,
//  2. singles: a digit with only one place in a box, row or column, or a
//     square with only one digit left,
//  3. one variant rule on its own (a thermometer, a cage, a dot...),
//  4. the medium and hard techniques from grade.ts.
//
// Candidates come from the digits on the board plus what earlier hints ruled
// out (`known`), not from the player's notes, which may be incomplete.

import { applyRemovals, techniqueList, type Deduction, type Removal } from './grade';
import { findConflicts } from './mistakes';
import { ALL, bit, digitsOf, distinctGroups, killerCombos, lowest, popcount, pruner, UNITS } from './solver';
import { box, col, row, type Constraint, type SudokuPuzzle } from './types';

export interface SudokuHint {
  /**
   * wrong: an entry to erase. place: a digit to fill in. eliminate: digits
   * ruled out of some squares. reveal: no step found, so a digit of the answer.
   */
  kind: 'wrong' | 'place' | 'eliminate' | 'reveal';
  text: string;
  /** Squares that explain the hint. */
  focus: number[];
  /** Squares the hint is about. */
  targets: number[];
  place?: { cell: number; digit: number };
  removals?: Removal[];
}

const BOX_NAMES = [
  'the top-left box', 'the top-middle box', 'the top-right box',
  'the middle-left box', 'the centre box', 'the middle-right box',
  'the bottom-left box', 'the bottom-middle box', 'the bottom-right box',
];

export const cellName = (i: number) => `row ${row(i) + 1}, column ${col(i) + 1}`;
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
/** "a 7", "an 8". */
const aDigit = (d: number) => (d === 8 ? `an ${d}` : `a ${d}`);

/** UNITS holds row k at 2k, column k at 2k + 1, then the boxes. */
function unitName(ui: number): string {
  if (ui >= 18) return BOX_NAMES[ui - 18];
  return ui % 2 === 0 ? `row ${ui / 2 + 1}` : `column ${(ui - 1) / 2 + 1}`;
}

function groupName(g: number[], constraints: Constraint[]): string {
  const ui = UNITS.indexOf(g);
  if (ui >= 0) return unitName(ui);
  const c = constraints.find((c) => 'cells' in c && c.cells === g);
  return c?.type === 'renban' ? 'this purple line' : 'this cage';
}

/** "3", "3 or 8", "1, 2 or 3". */
function listDigits(ds: (number | string)[], joiner = 'or'): string {
  if (ds.length <= 1) return ds.join('');
  return `${ds.slice(0, -1).join(', ')} ${joiner} ${ds[ds.length - 1]}`;
}

/** What a cell can still be: "only 2 to 5", "only 3 or 8", or "not 5". */
function whatsLeft(before: number, after: number): string {
  const left = digitsOf(after), gone = digitsOf(before & ~after);
  const run = left.length >= 3 && left[left.length - 1] - left[0] === left.length - 1;
  if (left.length <= 4 || run) return `can only be ${run ? `${left[0]} to ${left[left.length - 1]}` : listDigits(left)}`;
  return `can't be ${listDigits(gone)}`;
}

const sees = (a: number, b: number) => a !== b && (row(a) === row(b) || col(a) === col(b) || box(a) === box(b));

/** The opening words for a rule, given the constraint. */
function ruleWords(c: Constraint, cand: Int32Array): string {
  switch (c.type) {
    case 'thermo':
      return 'Digits on a thermometer get bigger from the bulb';
    case 'whisper':
      return 'Neighbours on a green line differ by at least 5';
    case 'renban':
      return `The ${c.cells.length} squares on this purple line hold ${c.cells.length} consecutive digits`;
    case 'kropki':
      return c.color === 'white' ? 'A white dot joins two consecutive digits' : 'A black dot joins a digit and its double';
    case 'xv':
      return c.sum === 10 ? 'The two digits at an X add up to 10' : 'The two digits at a V add up to 5';
    case 'killer': {
      const fits = killerCombos(c.cells.length, c.sum).filter((m) => c.cells.every((i) => cand[i] & m));
      const sets = fits.length <= 3 ? ` (${fits.map((m) => digitsOf(m).join('+')).join(' or ')})` : '';
      return `This cage's ${c.cells.length} digits add up to ${c.sum}${sets}`;
    }
  }
}

function ruleNoun(c: Constraint): string {
  return { thermo: 'thermometer', whisper: 'line', renban: 'line', kropki: 'dot', xv: c.type === 'xv' && c.sum === 5 ? 'V' : 'X', killer: 'cage' }[c.type];
}

/** Squares the rule is about. */
const ruleCells = (c: Constraint) => ('cells' in c ? c.cells : [c.a, c.b]);

/** Describes what removals leave behind, grouping squares that end up alike. */
function consequences(before: Int32Array, after: Int32Array, cells: number[]): string {
  const byPhrase = new Map<string, number[]>();
  for (const i of cells) {
    const phrase = whatsLeft(before[i], after[i]);
    byPhrase.set(phrase, [...(byPhrase.get(phrase) ?? []), i]);
  }
  if (byPhrase.size === 1 && cells.length > 1) return `the ringed squares ${[...byPhrase.keys()][0]}`;
  const parts = [...byPhrase].slice(0, 3).map(([phrase, is]) => `${listDigits(is.map(cellName), 'and')} ${phrase}`);
  const shown = [...byPhrase.values()].slice(0, 3).flat().length;
  const more = cells.length > shown ? `, and ${cells.length - shown} more ringed square${cells.length - shown > 1 ? 's' : ''} narrow down too` : '';
  return parts.join('; ') + more;
}

/** A sentence for any square these removals leave with one digit. */
function newSingles(before: Int32Array, after: Int32Array, cells: number[]): string {
  const singles = cells.filter((i) => popcount(before[i]) > 1 && popcount(after[i]) === 1);
  if (!singles.length) return '';
  const i = singles[0];
  return ` That leaves ${cellName(i)} with only ${lowest(after[i])}.`;
}

function explain(d: Deduction, constraints: Constraint[]): { text: string; focus: number[] } {
  switch (d.kind) {
    case 'pointing': {
      const line = unitName(UNITS.indexOf(d.line)), bx = unitName(UNITS.indexOf(d.box));
      return {
        text: `In ${bx}, ${d.digit} can only go in the highlighted squares, which are all in ${line}. Whichever one it is, ${line} gets its ${d.digit} there, so no other square in ${line} can be ${d.digit}.`,
        focus: d.shared,
      };
    }
    case 'claiming': {
      const line = unitName(UNITS.indexOf(d.line)), bx = unitName(UNITS.indexOf(d.box));
      return {
        text: `In ${line}, ${d.digit} can only go in the highlighted squares, which are all inside ${bx}. So ${bx} gets its ${d.digit} there, and no other square in ${bx} can be ${d.digit}.`,
        focus: d.shared,
      };
    }
    case 'nakedSubset': {
      const n = d.cells.length, name = groupName(d.group, constraints);
      return {
        text: `The ${n} highlighted squares in ${name} can only hold ${listDigits(d.digits)} between them, so they use up those ${n} digits. No other square in ${name} can be ${listDigits(d.digits)}.`,
        focus: d.cells,
      };
    }
    case 'hiddenSubset': {
      const n = d.cells.length, name = groupName(d.group, constraints);
      return {
        text: `In ${name}, ${listDigits(d.digits, 'and')} only fit in the ${n} highlighted squares. Those squares have to hold those ${n} digits, so they can't be anything else.`,
        focus: d.cells,
      };
    }
    case 'fish': {
      const [lineWord, crossWord] = d.byRows ? ['rows', 'columns'] : ['columns', 'rows'];
      const lines = listDigits(d.lines.map((k) => k + 1), 'and');
      const across = listDigits(d.across.map((x) => x + 1), 'and');
      const name = d.lines.length === 2 ? 'an X-wing' : 'a swordfish';
      const focus = d.lines.flatMap((k) => d.across.map((x) => (d.byRows ? k * 9 + x : x * 9 + k)));
      return {
        text: `This is ${name}: in ${lineWord} ${lines}, ${d.digit} can only go in ${crossWord} ${across}. Each of those ${lineWord} needs ${aDigit(d.digit)}, so between them they fill ${crossWord} ${across} with ${d.digit}s. No other square in those ${crossWord} can be ${d.digit}.`,
        focus: focus.filter((i) => i >= 0 && i < 81),
      };
    }
    case 'forcing':
      return {
        text: `Suppose ${cellName(d.cell)} were ${d.digit}. Following that through with simple steps soon leaves some square with no digit that fits. So it can't be ${d.digit}.`,
        focus: [d.cell],
      };
  }
}

export function sudokuHint(puzzle: SudokuPuzzle, grid: number[], known: ArrayLike<number>): SudokuHint {
  const { givens, solution, constraints } = puzzle;

  // 1. Mistakes first.
  const wrong = grid.flatMap((d, i) => (d && !givens[i] && d !== solution[i] ? [i] : []));
  if (wrong.length) {
    const conflicts = findConflicts(grid, constraints);
    const i = wrong.find((j) => conflicts.has(j)) ?? wrong[0];
    const twin = grid.findIndex((d, j) => d === grid[i] && sees(i, j));
    let text: string;
    if (twin >= 0) {
      const where = row(twin) === row(i) ? 'row' : col(twin) === col(i) ? 'column' : 'box';
      text = `This ${grid[i]} clashes with the ${grid[i]} already in its ${where}.`;
    } else if (conflicts.has(i)) {
      text = `This ${grid[i]} breaks one of the puzzle's rules: check the lines, dots or cages it's part of.`;
    } else {
      text = `This ${grid[i]} isn't right. Nothing clashes with it yet, but it isn't part of the solution.`;
    }
    return { kind: 'wrong', text, focus: twin >= 0 ? [twin] : [], targets: [i] };
  }

  // Candidates: every digit, minus what earlier hints ruled out and what the
  // digits on the board already rule out in their groups.
  const groups = distinctGroups(constraints);
  const cand = new Int32Array(81);
  for (let i = 0; i < 81; i++) cand[i] = grid[i] ? bit(grid[i]) : ALL & ~known[i];
  for (let i = 0; i < 81; i++) {
    if (!grid[i]) continue;
    for (const g of groups) if (g.includes(i)) for (const j of g) if (j !== i && !grid[j]) cand[j] &= ~bit(grid[i]);
  }
  const placeHint = (cell: number, text: string, focus: number[]): SudokuHint => ({
    kind: 'place',
    text,
    focus,
    targets: [cell],
    place: { cell, digit: lowest(cand[cell]) || solution[cell] },
  });

  // 2a. Hidden singles: boxes first (easiest to spot), then rows and columns.
  const unitOrder = [...UNITS.keys()].sort((a, b) => Number(b >= 18) - Number(a >= 18));
  for (const ui of unitOrder) {
    const unit = UNITS[ui];
    for (let d = 1; d <= 9; d++) {
      if (unit.some((i) => grid[i] === d)) continue;
      const spots = unit.filter((i) => !grid[i] && cand[i] & bit(d));
      if (spots.length !== 1) continue;
      const cell = spots[0];
      // Show the d's that block the other empty squares.
      const blockers = new Set<number>();
      for (const j of unit) {
        if (grid[j] || j === cell) continue;
        const b = grid.findIndex((x, k) => x === d && sees(j, k));
        if (b >= 0) blockers.add(b);
      }
      const others = unit.filter((j) => !grid[j] && j !== cell).length;
      const why = others
        ? ` The other empty squares there are ruled out${blockers.size ? ' by the highlighted ' + d + (blockers.size > 1 ? 's' : '') : ''}${known.length && unit.some((j) => known[j] & bit(d)) ? ' or by earlier hints' : ''}.`
        : '';
      return {
        ...placeHint(cell, `${d} has to go in ${cellName(cell)}: it's the only square in ${unitName(ui)} where ${aDigit(d)} fits.${why}`, [...blockers]),
        place: { cell, digit: d },
      };
    }
  }

  // 2b. Naked singles.
  for (let i = 0; i < 81; i++) {
    if (grid[i] || popcount(cand[i]) !== 1) continue;
    const d = lowest(cand[i]);
    const seen = new Map<number, number>(); // digit -> a square that has it
    for (const g of groups) {
      if (!g.includes(i)) continue;
      for (const j of g) if (grid[j] && !seen.has(grid[j])) seen.set(grid[j], j);
    }
    const byBoard = seen.size === 8;
    const extra = groups.some((g) => g.includes(i) && !UNITS.includes(g))
      ? (constraints.some((c) => c.type === 'killer') ? ', box or cage' : ', box or line')
      : ' or box';
    return placeHint(
      i,
      `${cap(cellName(i))} can only be ${d}. ${byBoard ? `Every other digit is already in its row, column${extra}.` : `The other digits are either already in its row, column${extra}, or were ruled out by earlier hints.`}`,
      [...seen.values()],
    );
  }

  // 3. One variant rule at a time. Prefer a rule that settles a square.
  let firstRule: SudokuHint | null = null;
  for (const c of constraints) {
    const after = cand.slice();
    if (pruner(c)(after) !== 2) continue;
    const changed = [...Array(81).keys()].filter((i) => after[i] !== cand[i]);
    const settled = changed.find((i) => !grid[i] && popcount(after[i]) === 1);
    const opening = ruleWords(c, cand);
    if (settled !== undefined) {
      const d = lowest(after[settled]);
      // Would the rule alone settle it, or do digits already on the board help?
      const alone = cand.slice();
      alone[settled] = ALL & ~known[settled];
      pruner(c)(alone);
      const alsoFits = digitsOf(alone[settled]).filter((x) => x !== d);
      const why = alsoFits.length
        ? ` (${listDigits(alsoFits)} would also suit the ${ruleNoun(c)}, but ${alsoFits.length > 1 ? 'they are' : "it's"} already ruled out there by its row, column or box${known[settled] ? ' or by earlier hints' : ''})`
        : '';
      return {
        kind: 'place',
        text: `${opening}, so ${cellName(settled)} must be ${d}${why}.`,
        focus: ruleCells(c),
        targets: [settled],
        place: { cell: settled, digit: lowest(after[settled]) },
      };
    }
    firstRule ??= {
      kind: 'eliminate',
      text: `${opening}, so ${consequences(cand, after, changed)}.`,
      focus: ruleCells(c),
      targets: changed,
      removals: changed.map((i) => [i, cand[i] & ~after[i]] as Removal),
    };
  }
  if (firstRule) return firstRule;

  // 4. Harder techniques.
  for (const [, technique] of techniqueList(constraints)) {
    const d = technique(cand);
    if (!d) continue;
    const after = cand.slice();
    applyRemovals(after, d.removals);
    const targets = d.removals.map(([i]) => i);
    const { text, focus } = explain(d, constraints);
    if (d.kind === 'forcing') {
      return {
        kind: 'place',
        text: `${text} It must be ${lowest(after[d.cell])}.`,
        focus: [],
        targets: [d.cell],
        place: { cell: d.cell, digit: lowest(after[d.cell]) },
      };
    }
    return { kind: 'eliminate', text: text + newSingles(cand, after, targets), focus, targets, removals: d.removals };
  }

  // 5. Nothing found: give a digit.
  const cell = grid.findIndex((d) => !d);
  return {
    kind: 'reveal',
    text: `I couldn't find a simple next step from here, so here's one digit of the answer: ${cellName(cell)} is ${solution[cell]}.`,
    focus: [],
    targets: [cell],
    place: { cell, digit: solution[cell] },
  };
}
