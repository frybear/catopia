// Which filled-in cells break a rule, for showing mistakes while playing.
// Only rules that can already be judged are checked: a thermo with a gap is
// checked between the cells that are filled in.

import { box, col, row, type Constraint } from './types';

export function findConflicts(grid: number[], constraints: Constraint[]): Set<number> {
  const bad = new Set<number>();
  const filled = (i: number) => grid[i] > 0;

  // Repeats in a row, column or box.
  for (const key of [row, col, box]) {
    const seen = new Map<string, number[]>();
    for (let i = 0; i < 81; i++) {
      if (!filled(i)) continue;
      const k = `${key(i)}:${grid[i]}`;
      const list = seen.get(k);
      if (list) list.push(i);
      else seen.set(k, [i]);
    }
    for (const list of seen.values()) if (list.length > 1) list.forEach((i) => bad.add(i));
  }

  const flag = (...cells: number[]) => cells.forEach((i) => bad.add(i));

  for (const c of constraints) {
    switch (c.type) {
      case 'thermo': {
        // Every filled cell must be bigger than every filled cell before it.
        const filledCells = c.cells.filter(filled);
        for (let k = 1; k < filledCells.length; k++) {
          for (let j = 0; j < k; j++) {
            const a = filledCells[j], b = filledCells[k];
            const steps = c.cells.indexOf(b) - c.cells.indexOf(a);
            if (grid[b] - grid[a] < steps) flag(a, b);
          }
        }
        break;
      }
      case 'whisper':
        for (let k = 1; k < c.cells.length; k++) {
          const a = c.cells[k - 1], b = c.cells[k];
          if (filled(a) && filled(b) && Math.abs(grid[a] - grid[b]) < 5) flag(a, b);
        }
        for (const i of c.cells) if (grid[i] === 5) flag(i); // 5 has no partner on a whisper
        break;
      case 'renban': {
        const cells = c.cells.filter(filled);
        const ds = cells.map((i) => grid[i]);
        if (new Set(ds).size !== ds.length || (ds.length && Math.max(...ds) - Math.min(...ds) > c.cells.length - 1)) {
          flag(...cells);
        }
        break;
      }
      case 'kropki': {
        if (!filled(c.a) || !filled(c.b)) break;
        const x = grid[c.a], y = grid[c.b];
        const ok = c.color === 'white' ? Math.abs(x - y) === 1 : x === 2 * y || y === 2 * x;
        if (!ok) flag(c.a, c.b);
        break;
      }
      case 'xv':
        if (filled(c.a) && filled(c.b) && grid[c.a] + grid[c.b] !== c.sum) flag(c.a, c.b);
        break;
      case 'killer': {
        const cells = c.cells.filter(filled);
        const ds = cells.map((i) => grid[i]);
        const sum = ds.reduce((a, b) => a + b, 0);
        const full = cells.length === c.cells.length;
        if (new Set(ds).size !== ds.length || sum > c.sum || (full && sum !== c.sum)) flag(...cells);
        break;
      }
    }
  }
  return bad;
}
