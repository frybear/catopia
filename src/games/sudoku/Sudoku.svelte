<script lang="ts">
  import { onDestroy } from 'svelte';
  import { nextPuzzle, prefetch } from '../../lib/puzzles';
  import { generateSudoku } from './generator';
  import { sudokuHint, type SudokuHint } from './hints';
  import { findConflicts } from './mistakes';
  import {
    col,
    row,
    type Constraint,
    type ConstraintType,
    type Difficulty,
    type SudokuPuzzle,
    type Variant,
  } from './types';

  let {
    bestTimes,
    onWin,
  }: {
    bestTimes: Record<string, number>;
    /** Called once per solved puzzle, with its best-time key and the time in seconds. */
    onWin: (key: string, seconds: number) => void;
  } = $props();

  const VARIANTS: { id: Variant; label: string }[] = [
    { id: 'classic', label: 'Classic' },
    { id: 'thermo', label: 'Thermo' },
    { id: 'renban', label: 'Renban' },
    { id: 'whisper', label: 'Whisper' },
    { id: 'kropki', label: 'Kropki' },
    { id: 'xv', label: 'XV' },
    { id: 'killer', label: 'Killer' },
    { id: 'mixed', label: 'Mixed' },
  ];

  const RULES: Record<ConstraintType, string> = {
    thermo: 'Gray thermometers: digits get bigger from the bulb.',
    renban: 'Purple lines: a set of different, consecutive digits, in any order.',
    whisper: 'Green lines: digits next to each other on the line differ by at least 5.',
    kropki: 'White dot: the two digits are consecutive. Black dot: one is double the other. Not every such pair has a dot.',
    xv: 'X: the two digits add up to 10. V: they add up to 5. Not every such pair is marked.',
    killer: 'Dashed cages: digits don’t repeat and add up to the small number.',
  };

  const DIFFICULTIES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

  let variant = $state<Variant>('classic');
  let difficulty = $state<Difficulty>('easy');
  const first = generateSudoku('classic', 'easy');
  prefetch({ game: 'sudoku', variant: 'classic', difficulty: 'easy' });
  /** True while a new puzzle is being made. */
  let loading = $state(false);
  let request = 0;
  let puzzle = $state<SudokuPuzzle>(first);
  let entries = $state<number[]>(new Array(81).fill(0));
  /** Pencil marks: bit d-1 set means digit d is noted. */
  let notes = $state<number[]>(new Array(81).fill(0));
  let selected = $state<number[]>([]);
  let noteMode = $state(false);
  let history = $state<{ entries: number[]; notes: number[] }[]>([]);
  let startedAt = $state<number | null>(null);
  let solvedAt = $state<number | null>(null);
  let now = $state(performance.now());
  let lastWin = $state<{ seconds: number; best: boolean } | null>(null);
  /** The hint on show, if any. */
  let hint = $state<SudokuHint | null>(null);
  /** Digits earlier hints ruled out, per square (a bit mask). */
  let known = $state<number[]>(new Array(81).fill(0));
  let hintsUsed = $state(0);

  const ticker = setInterval(() => (now = performance.now()), 250);
  onDestroy(() => clearInterval(ticker));

  async function newPuzzle(v: Variant = variant, d: Difficulty = difficulty) {
    variant = v;
    difficulty = d;
    const mine = ++request;
    loading = true;
    selected = [];
    const next = await nextPuzzle({ game: 'sudoku', variant: v, difficulty: d });
    if (mine !== request) return; // a newer request replaced this one
    loading = false;
    puzzle = next;
    entries = new Array(81).fill(0);
    notes = new Array(81).fill(0);
    selected = [];
    history = [];
    hint = null;
    known = new Array(81).fill(0);
    hintsUsed = 0;
    startedAt = null;
    solvedAt = null;
    lastWin = null;
  }

  const grid = $derived(puzzle.givens.map((g, i) => g || entries[i]));
  const conflicts = $derived(findConflicts(grid, puzzle.constraints));
  const solved = $derived(solvedAt !== null);
  const seconds = $derived(
    startedAt === null ? 0 : Math.max(0, Math.floor(((solvedAt ?? now) - startedAt) / 1000)),
  );
  /** Best times are kept per variant and the grade the puzzle actually got. */
  const timeKey = $derived(`sudoku:${puzzle.variant}:${puzzle.difficulty}`);
  const best = $derived(bestTimes[timeKey]);
  const ruleTypes = $derived([...new Set(puzzle.constraints.map((c) => c.type))]);
  /** The digit in the one selected cell, to highlight the same digit elsewhere. */
  const focusDigit = $derived(selected.length === 1 ? grid[selected[0]] : 0);
  /** How many of each digit are placed, to grey out finished digits on the pad. */
  const placedCount = $derived([...Array(10).keys()].map((d) => grid.filter((x) => x === d).length));

  // ---- editing -------------------------------------------------------------

  function edit(update: (e: number[], n: number[]) => void) {
    if (solved || loading) return;
    const e = [...entries], n = [...notes];
    update(e, n);
    if (e.every((x, i) => x === entries[i]) && n.every((x, i) => x === notes[i])) return;
    history = [...history, { entries, notes }];
    entries = e;
    notes = n;
    hint = null;
    if (startedAt === null) startedAt = now = performance.now();
    const full = puzzle.givens.map((g, i) => g || e[i]);
    if (full.every((d, i) => d === puzzle.solution[i])) {
      solvedAt = performance.now();
      selected = [];
      const time = Math.round(((solvedAt - startedAt) / 1000) * 10) / 10;
      // Best times only count puzzles solved without hints.
      lastWin = { seconds: time, best: !hintsUsed && (best === undefined || time < best) };
      if (!hintsUsed) onWin(timeKey, time);
    }
  }

  const editable = (i: number) => !puzzle.givens[i];

  function peers(i: number): number[] {
    return [...Array(81).keys()].filter(
      (j) => j !== i && (row(j) === row(i) || col(j) === col(i) || (Math.floor(row(j) / 3) === Math.floor(row(i) / 3) && Math.floor(col(j) / 3) === Math.floor(col(i) / 3))),
    );
  }

  function enter(d: number, asNote = noteMode) {
    const cells = selected.filter(editable);
    if (!cells.length) return;
    if (asNote) {
      const b = 1 << (d - 1);
      const allHave = cells.every((i) => notes[i] & b);
      edit((_, n) => cells.forEach((i) => (n[i] = allHave ? n[i] & ~b : n[i] | b)));
      return;
    }
    // Typing the digit a cell already has clears it.
    const clear = cells.every((i) => entries[i] === d);
    edit((e, n) => {
      for (const i of cells) {
        e[i] = clear ? 0 : d;
        // Placing a digit removes it from the notes it now rules out.
        if (!clear) for (const j of peers(i)) n[j] &= ~(1 << (d - 1));
      }
    });
  }

  function erase() {
    const cells = selected.filter(editable);
    edit((e, n) =>
      cells.forEach((i) => {
        if (e[i]) e[i] = 0;
        else n[i] = 0;
      }),
    );
  }

  function undo() {
    if (!history.length || solved) return;
    const last = history[history.length - 1];
    entries = last.entries;
    notes = last.notes;
    history = history.slice(0, -1);
    hint = null;
  }

  // ---- hints ---------------------------------------------------------------

  function showHint() {
    if (solved || loading) return;
    const h = sudokuHint(puzzle, grid, known);
    hint = h;
    hintsUsed++;
    if (startedAt === null) startedAt = now = performance.now();
    // What a hint rules out stays known, so the next hint moves on.
    if (h.removals) {
      const next = [...known];
      for (const [i, m] of h.removals) next[i] |= m;
      known = next;
    }
  }

  /** Does what the hint suggests. */
  function applyHint() {
    const h = hint;
    if (!h) return;
    if (h.kind === 'wrong') {
      edit((e) => h.targets.forEach((i) => (e[i] = 0)));
    } else if (h.place) {
      selected = [h.place.cell];
      enter(h.place.digit, false);
    } else if (h.removals) {
      const removals = h.removals;
      edit((_, n) => removals.forEach(([i, m]) => (n[i] &= ~m)));
    }
    hint = null;
  }

  const hintAction = $derived(
    !hint
      ? null
      : hint.kind === 'wrong'
        ? 'Erase it'
        : hint.place
          ? 'Fill it in'
          : hint.removals?.some(([i, m]) => notes[i] & m)
            ? 'Update my notes'
            : null,
  );
  const hintFocus = $derived(new Set(hint?.focus ?? []));
  const hintTargets = $derived(new Set(hint?.targets ?? []));

  // ---- selecting -------------------------------------------------------------

  let dragging = false;

  function cellAt(e: PointerEvent): number | null {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-i]');
    return el ? Number(el.dataset.i) : null;
  }

  function onPointerDown(e: PointerEvent) {
    const i = cellAt(e);
    if (i === null || solved || loading) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragging = true;
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      selected = selected.includes(i) ? selected.filter((j) => j !== i) : [...selected, i];
    } else {
      selected = [i];
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragging) return;
    const i = cellAt(e);
    if (i !== null && !selected.includes(i)) selected = [...selected, i];
  }

  function onPointerUp() {
    dragging = false;
  }

  function onKey(e: KeyboardEvent) {
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, dialog')) return;
    if (solved) return;
    const d = /^Digit([1-9])$/.exec(e.code)?.[1] ?? /^Numpad([1-9])$/.exec(e.code)?.[1];
    if (d) {
      e.preventDefault();
      enter(Number(d), noteMode !== e.shiftKey);
    } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      e.preventDefault();
      erase();
    } else if (e.key === 'n' || e.key === 'N' || e.key === ' ') {
      e.preventDefault();
      noteMode = !noteMode;
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
      e.preventDefault();
      undo();
    } else if (e.key.startsWith('Arrow') && selected.length) {
      e.preventDefault();
      const last = selected[selected.length - 1];
      let r = row(last), c = col(last);
      if (e.key === 'ArrowUp') r = (r + 8) % 9;
      if (e.key === 'ArrowDown') r = (r + 1) % 9;
      if (e.key === 'ArrowLeft') c = (c + 8) % 9;
      if (e.key === 'ArrowRight') c = (c + 1) % 9;
      const next = r * 9 + c;
      selected = e.shiftKey ? [...selected, next] : [next];
    } else if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey) {
      showHint();
    } else if (e.key === 'Escape') {
      if (hint) hint = null;
      else selected = [];
    }
  }

  // ---- drawing ---------------------------------------------------------------

  const center = (i: number) => `${col(i) + 0.5},${row(i) + 0.5}`;
  const lineOf = (c: Extract<Constraint, { cells: number[] }>) => c.cells.map(center).join(' ');

  /** Midpoint of the edge between two side-by-side cells. */
  const edgeMid = (a: number, b: number) => ({ x: (col(a) + col(b)) / 2 + 0.5, y: (row(a) + row(b)) / 2 + 0.5 });

  /** Dashed outline segments for a killer cage, drawn just inside its cells. */
  function cageSegments(cells: number[]): string {
    const set = new Set(cells);
    const has = (r: number, c: number) => r >= 0 && r < 9 && c >= 0 && c < 9 && set.has(r * 9 + c);
    const d = 0.1;
    const segs: string[] = [];
    for (const i of cells) {
      const r = row(i), c = col(i);
      if (!has(r - 1, c)) {
        const x1 = !has(r, c - 1) ? c + d : has(r - 1, c - 1) ? c - d : c;
        const x2 = !has(r, c + 1) ? c + 1 - d : has(r - 1, c + 1) ? c + 1 + d : c + 1;
        segs.push(`M${x1} ${r + d}H${x2}`);
      }
      if (!has(r + 1, c)) {
        const x1 = !has(r, c - 1) ? c + d : has(r + 1, c - 1) ? c - d : c;
        const x2 = !has(r, c + 1) ? c + 1 - d : has(r + 1, c + 1) ? c + 1 + d : c + 1;
        segs.push(`M${x1} ${r + 1 - d}H${x2}`);
      }
      if (!has(r, c - 1)) {
        const y1 = !has(r - 1, c) ? r + d : has(r - 1, c - 1) ? r - d : r;
        const y2 = !has(r + 1, c) ? r + 1 - d : has(r + 1, c - 1) ? r + 1 + d : r + 1;
        segs.push(`M${c + d} ${y1}V${y2}`);
      }
      if (!has(r, c + 1)) {
        const y1 = !has(r - 1, c) ? r + d : has(r - 1, c + 1) ? r - d : r;
        const y2 = !has(r + 1, c) ? r + 1 - d : has(r + 1, c + 1) ? r + 1 + d : r + 1;
        segs.push(`M${c + 1 - d} ${y1}V${y2}`);
      }
    }
    return segs.join('');
  }

  const lines = $derived(puzzle.constraints.filter((c) => c.type === 'thermo' || c.type === 'renban' || c.type === 'whisper'));
  const cages = $derived(
    puzzle.constraints.flatMap((c) =>
      c.type === 'killer' ? [{ path: cageSegments(c.cells), label: c.sum, at: Math.min(...c.cells) }] : [],
    ),
  );
  const dots = $derived(
    puzzle.constraints.flatMap((c) => (c.type === 'kropki' || c.type === 'xv' ? [{ c, at: edgeMid(c.a, c.b) }] : [])),
  );
  const hasCages = $derived(cages.length > 0);
</script>

<svelte:window onkeydown={onKey} />

<div class="game">
  <div class="bar">
    <div class="group" role="group" aria-label="Variant">
      {#each VARIANTS as v (v.id)}
        <button class={{ on: v.id === variant }} onclick={() => newPuzzle(v.id)}>{v.label}</button>
      {/each}
    </div>
    <div class="group" role="group" aria-label="Difficulty">
      {#each Object.entries(DIFFICULTIES) as [id, label] (id)}
        <button class={{ on: id === difficulty }} onclick={() => newPuzzle(variant, id as Difficulty)}>{label}</button>
      {/each}
    </div>
    <div class="stats">
      <span title="Time">⏱ {seconds}s</span>
      {#if best !== undefined}<span class="best" title="Your best time">Best {best}s</span>{/if}
      <button onclick={() => newPuzzle()}>New puzzle</button>
    </div>
  </div>

  <div class="rules">
    {#if loading}
      <p>Making a puzzle…</p>
    {:else if solved}
      <p>
        <b>Solved!</b> {lastWin?.seconds}s{lastWin?.best ? ', a new best!' : '.'}
        {#if hintsUsed}With {hintsUsed} hint{hintsUsed > 1 ? 's' : ''} (best times only count puzzles solved without hints).{/if}
      </p>
    {:else if hint}
      <div class={['hint', hint.kind]} role="status">
        <p>💡 {hint.text}</p>
        <div class="hint-actions">
          {#if hintAction}<button class="primary" onclick={applyHint}>{hintAction}</button>{/if}
          <button onclick={showHint}>Next hint</button>
          <button onclick={() => (hint = null)}>Close</button>
        </div>
      </div>
    {:else}
      {#if puzzle.difficulty !== difficulty}
        <p><i>This one came out {DIFFICULTIES[puzzle.difficulty]}.</i></p>
      {/if}
      <p>Fill every row, column and 3×3 box with the digits 1 to 9.</p>
      {#each ruleTypes as t (t)}<p>{RULES[t]}</p>{/each}
    {/if}
  </div>

  <div class="play">
    <div
      class={['board', { solved, loading, cages: hasCages }]}
      role="grid"
      aria-label="Sudoku board"
      tabindex="-1"
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={onPointerUp}
    >
      <!-- Lines sit under the digits. -->
      <svg class="under" viewBox="0 0 9 9" aria-hidden="true">
        {#each lines as l, k (k)}
          {#if l.type === 'thermo'}
            <polyline points={lineOf(l)} class="thermo" />
            <circle cx={col(l.cells[0]) + 0.5} cy={row(l.cells[0]) + 0.5} r="0.36" class="bulb" />
          {:else}
            <polyline points={lineOf(l)} class={l.type} />
          {/if}
        {/each}
      </svg>

      {#each grid as digit, i (i)}
        <div
          class={[
            'cell',
            {
              given: !!puzzle.givens[i],
              sel: selected.includes(i),
              same: focusDigit > 0 && digit === focusDigit && !selected.includes(i),
              bad: conflicts.has(i),
              'hint-focus': hintFocus.has(i),
              'hint-target': hintTargets.has(i),
            },
          ]}
          data-i={i}
          role="gridcell"
          aria-label={`Row ${row(i) + 1}, column ${col(i) + 1}: ${digit || 'empty'}`}
        >
          {#if digit}
            <span class="digit">{digit}</span>
          {:else if notes[i]}
            <span class="notes">
              {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as n (n)}<span>{notes[i] & (1 << (n - 1)) ? n : ''}</span>{/each}
            </span>
          {/if}
        </div>
      {/each}

      <!-- Grid lines, cages and dots sit on top. -->
      <svg class="over" viewBox="0 0 9 9" aria-hidden="true">
        {#each [1, 2, 4, 5, 7, 8] as k (k)}
          <line x1={k} y1="0" x2={k} y2="9" class="thin" />
          <line x1="0" y1={k} x2="9" y2={k} class="thin" />
        {/each}
        {#each [3, 6] as k (k)}
          <line x1={k} y1="0" x2={k} y2="9" class="thick" />
          <line x1="0" y1={k} x2="9" y2={k} class="thick" />
        {/each}
        {#each cages as cage, k (k)}
          <path d={cage.path} class="cage" />
          <text x={col(cage.at) + 0.07} y={row(cage.at) + 0.27} class="sum">{cage.label}</text>
        {/each}
        {#each dots as { c: dot, at }, k (k)}
          {#if dot.type === 'kropki'}
            <circle cx={at.x} cy={at.y} r="0.12" class={['kropki', dot.color]} />
          {:else if dot.type === 'xv'}
            <circle cx={at.x} cy={at.y} r="0.17" class="xv-bg" />
            <text x={at.x} y={at.y} class="xv">{dot.sum === 10 ? 'X' : 'V'}</text>
          {/if}
        {/each}
      </svg>
    </div>

    <div class="pad">
      <div class="digits">
        {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as d (d)}
          <button
            class={{ done: placedCount[d] >= 9 }}
            disabled={solved}
            onpointerdown={(e) => e.preventDefault()}
            onclick={() => enter(d)}>{d}</button
          >
        {/each}
      </div>
      <div class="tools">
        <button class={{ on: noteMode }} aria-pressed={noteMode} onclick={() => (noteMode = !noteMode)} disabled={solved}>
          ✏️ Notes
        </button>
        <button onclick={erase} disabled={solved}>⌫ Erase</button>
        <button onclick={undo} disabled={!history.length || solved}>↶ Undo</button>
        <button onclick={showHint} disabled={solved || loading}>💡 Hint</button>
      </div>
      <p class="keys">
        Drag or Ctrl-click to select several squares. Keys: 1–9, Shift + digit for a note, Backspace to erase, N for notes
        mode, H for a hint, arrows to move.
      </p>
    </div>
  </div>
</div>

<style>
  .game {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: auto;
    padding: 0.75rem 1rem;
    box-sizing: border-box;
    gap: 0.5rem;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .group,
  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
  }
  .stats {
    gap: 0.8rem;
    font-weight: bold;
    font-variant-numeric: tabular-nums;
  }
  .best {
    color: #c78a1c;
  }
  button.on {
    background: #ffe08a;
  }
  .rules p {
    margin: 0;
    font-size: 0.88rem;
  }
  .hint {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    padding: 0.5rem 0.75rem;
    border: 2px solid var(--ink);
    border-radius: 0.75rem;
    background: #fff6d6;
  }
  .hint.wrong {
    background: #ffe3df;
  }
  .hint p {
    flex: 1 1 20rem;
    font-size: 0.95rem;
  }
  .hint-actions {
    display: flex;
    gap: 0.4rem;
  }
  .hint-actions button {
    padding: 0.3rem 0.8rem;
    font-size: 0.9rem;
  }
  .cell.hint-focus {
    background: rgb(120 180 255 / 0.3);
  }
  .cell.hint-target {
    box-shadow: inset 0 0 0 3px #f08a24;
  }
  .play {
    display: flex;
    flex-wrap: wrap;
    gap: 1.25rem;
    justify-content: center;
    align-items: flex-start;
    padding-bottom: 1rem;
  }

  /* ---- board ---- */
  .board.loading {
    opacity: 0.4;
    pointer-events: none;
  }
  .board {
    --cell: clamp(32px, calc((100vw - 2.5rem) / 9), 56px);
    position: relative;
    display: grid;
    grid-template-columns: repeat(9, var(--cell));
    grid-auto-rows: var(--cell);
    border: 3px solid var(--ink);
    border-radius: 8px;
    background: #fff;
    box-shadow: 3px 3px 0 var(--ink);
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
    outline: none;
    -webkit-tap-highlight-color: transparent;
    flex: none;
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .under {
    z-index: 0;
  }
  .over {
    z-index: 2;
  }
  .cell {
    position: relative;
    z-index: 1;
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .cell.sel {
    background: rgb(255 214 102 / 0.55);
  }
  .cell.same {
    background: rgb(255 179 193 / 0.35);
  }
  .digit {
    font-size: calc(var(--cell) * 0.6);
    color: #3b6fd4;
    font-weight: 600;
    line-height: 1;
  }
  .given .digit {
    color: var(--ink);
    font-weight: 700;
  }
  .bad .digit {
    color: #d8443c;
  }
  .notes {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    width: 84%;
    height: 84%;
    font-size: calc(var(--cell) * 0.22);
    line-height: 1;
    color: #555;
    text-align: center;
    align-items: center;
  }
  .cages .notes {
    /* Leave room for cage sums in the top-left corner. */
    margin-top: 12%;
    height: 76%;
  }
  .thin {
    stroke: rgb(43 43 43 / 0.25);
    stroke-width: 0.02;
  }
  .thick {
    stroke: var(--ink);
    stroke-width: 0.06;
  }
  polyline {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .thermo {
    stroke: #cfcfcf;
    stroke-width: 0.3;
  }
  .bulb {
    fill: #cfcfcf;
  }
  .renban {
    stroke: #dcb8f5;
    stroke-width: 0.3;
  }
  .whisper {
    stroke: #5fbf6e;
    stroke-width: 0.13;
  }
  .cage {
    fill: none;
    stroke: var(--ink);
    stroke-width: 0.025;
    stroke-dasharray: 0.08 0.06;
  }
  .sum {
    font-size: 0.22px;
    font-weight: 700;
    fill: var(--ink);
    paint-order: stroke;
    stroke: #fff;
    stroke-width: 0.06px;
  }
  .kropki {
    stroke: var(--ink);
    stroke-width: 0.03;
  }
  .kropki.white {
    fill: #fff;
  }
  .kropki.black {
    fill: var(--ink);
  }
  .xv {
    font-size: 0.42px;
    font-weight: 800;
    fill: var(--ink);
    text-anchor: middle;
    dominant-baseline: central;
  }
  .xv-bg {
    fill: #fff;
  }

  /* ---- number pad ---- */
  .pad {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    width: min(100%, 15rem);
  }
  .digits {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
  }
  .digits button {
    aspect-ratio: 1.3;
    border-radius: 12px;
    font-size: 1.4rem;
    font-weight: bold;
    padding: 0;
  }
  .digits button.done {
    opacity: 0.35;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .keys {
    margin: 0;
    font-size: 0.75rem;
    opacity: 0.65;
  }
  @media (max-width: 700px) {
    .pad {
      width: 100%;
    }
    .digits {
      grid-template-columns: repeat(9, 1fr);
      gap: 0.25rem;
    }
    .digits button {
      aspect-ratio: 0.9;
      font-size: 1.15rem;
      border-radius: 8px;
    }
    .keys {
      display: none;
    }
  }
</style>
