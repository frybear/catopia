// A Minesweeper solver that only makes moves it can prove are safe. Used to
// make "no-guess" boards: a board is kept only if this solver can finish it
// from the first click.
//
// Rules it uses, in order:
// 1. Single number: if a number already touches as many known mines as it
//    shows, its other hidden neighbors are safe; if its hidden neighbors are
//    exactly the mines it still needs, they are all mines.
// 2. Pairs of numbers (covers patterns like 1-2-1 and 1-1 against a wall): for
//    numbers A and B, if B needs exactly as many more mines than A as it has
//    hidden cells that A doesn't touch, those cells are mines and A's own
//    extra cells are safe.
// 3. Mines left: if none are left, every hidden cell is safe; if every hidden
//    cell must be one, they all are.

export function gridNeighbors(rows: number, cols: number, index: number): number[] {
  const r = Math.floor(index / cols);
  const c = index % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
    }
  }
  return out;
}

const UNKNOWN = 0, OPEN = 1, MINE = 2;

interface Constraint {
  cells: number[];
  /** Mines still to be found among `cells`. */
  need: number;
}

/** True if the board can be finished from `start` without ever guessing. */
export function isSolvableWithoutGuessing(mines: boolean[], rows: number, cols: number, start: number): boolean {
  const total = rows * cols;
  if (mines[start]) return false;
  const around = Array.from({ length: total }, (_, i) => gridNeighbors(rows, cols, i));
  const adjacent = around.map((ns) => ns.filter((n) => mines[n]).length);
  const mineCount = mines.filter(Boolean).length;
  const known = new Uint8Array(total);
  let opened = 0;
  let found = 0;

  const open = (i: number) => {
    const stack = [i];
    while (stack.length) {
      const j = stack.pop()!;
      if (known[j] !== UNKNOWN) continue;
      // The solver only opens cells it has proved safe.
      if (mines[j]) throw new Error('Minesweeper solver opened a mine');
      known[j] = OPEN;
      opened++;
      if (adjacent[j] === 0) stack.push(...around[j]);
    }
  };
  const markMine = (i: number) => {
    if (known[i] === UNKNOWN) {
      known[i] = MINE;
      found++;
    }
  };

  open(start);
  const safeCells = total - mineCount;

  while (opened < safeCells) {
    let progress = false;

    // Collect what each open number still says about its hidden neighbors.
    const constraints: Constraint[] = [];
    for (let i = 0; i < total; i++) {
      if (known[i] !== OPEN || adjacent[i] === 0) continue;
      const cells: number[] = [];
      let minesAround = 0;
      for (const n of around[i]) {
        if (known[n] === UNKNOWN) cells.push(n);
        else if (known[n] === MINE) minesAround++;
      }
      if (cells.length) constraints.push({ cells, need: adjacent[i] - minesAround });
    }

    // Rule 1: single numbers.
    for (const { cells, need } of constraints) {
      if (need === 0) {
        for (const c of cells) open(c);
        progress = true;
      } else if (need === cells.length) {
        for (const c of cells) markMine(c);
        progress = true;
      }
    }
    if (progress) continue;

    // Rule 2: pairs of numbers that share hidden cells.
    const byCell = new Map<number, Constraint[]>();
    for (const con of constraints) {
      for (const c of con.cells) {
        let list = byCell.get(c);
        if (!list) byCell.set(c, (list = []));
        list.push(con);
      }
    }
    pairs: for (const a of constraints) {
      const inA = new Set(a.cells);
      const partners = new Set<Constraint>();
      for (const c of a.cells) for (const b of byCell.get(c)!) if (b !== a) partners.add(b);
      for (const b of partners) {
        const onlyB = b.cells.filter((c) => !inA.has(c));
        if (onlyB.length > 0 && b.need - a.need === onlyB.length) {
          const inB = new Set(b.cells);
          for (const c of onlyB) markMine(c);
          for (const c of a.cells) if (!inB.has(c)) open(c);
          progress = true;
          break pairs;
        }
      }
    }
    if (progress) continue;

    // Rule 3: mines left.
    const hidden: number[] = [];
    for (let i = 0; i < total; i++) if (known[i] === UNKNOWN) hidden.push(i);
    const minesLeft = mineCount - found;
    if (minesLeft === 0) {
      for (const c of hidden) open(c);
      continue;
    }
    if (minesLeft === hidden.length) {
      for (const c of hidden) markMine(c);
      continue;
    }

    return false; // stuck: the next move would be a guess
  }
  return true;
}
