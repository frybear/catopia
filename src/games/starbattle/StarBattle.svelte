<script lang="ts">
  import { onDestroy } from 'svelte';
  import { nextPuzzle, prefetch } from '../../lib/puzzles';
  import { REGION_COLORS } from './colors';
  import { starHint, type StarHint } from './hints';
  import {
    DIFFICULTIES,
    LEVELS,
    findMistakes,
    generatePuzzle,
    isSolved,
    type Difficulty,
    type Level,
    type Mark,
    type Puzzle,
  } from './logic';

  let {
    bestTimes,
    onWin,
  }: {
    bestTimes: Record<string, number>;
    /** Called once per solved puzzle, with its best-time key and the time in seconds. */
    onWin: (key: string, seconds: number) => void;
  } = $props();


  let level = $state<Level>('small');
  let difficulty = $state<Difficulty>('easy');
  const first = generatePuzzle('small', 'easy');
  prefetch({ game: 'starbattle', level: 'small', difficulty: 'easy' });
  /** True while a new puzzle is being made. */
  let loading = $state(false);
  let request = 0;
  let puzzle = $state<Puzzle>(first);
  let marks = $state<Mark[]>(blank(first));
  let history = $state<Mark[][]>([]);
  let startedAt = $state<number | null>(null);
  let solvedAt = $state<number | null>(null);
  let now = $state(performance.now());
  let lastWin = $state<{ seconds: number; best: boolean } | null>(null);
  /** The hint on show, if any. */
  let hint = $state<StarHint | null>(null);
  /** Squares earlier hints ruled out. */
  let known = $state<boolean[]>([]);
  let hintsUsed = $state(0);

  const ticker = setInterval(() => (now = performance.now()), 250);
  onDestroy(() => clearInterval(ticker));

  function blank(p: Puzzle): Mark[] {
    return new Array(p.size * p.size).fill('empty');
  }

  async function newPuzzle(l: Level = level, d: Difficulty = difficulty) {
    level = l;
    difficulty = d;
    const mine = ++request;
    loading = true;
    const next = await nextPuzzle({ game: 'starbattle', level: l, difficulty: d });
    if (mine !== request) return; // a newer request replaced this one
    loading = false;
    puzzle = next;
    marks = blank(puzzle);
    history = [];
    hint = null;
    known = [];
    hintsUsed = 0;
    startedAt = null;
    solvedAt = null;
    lastWin = null;
  }

  const solved = $derived(solvedAt !== null);
  const mistakes = $derived(findMistakes(puzzle, marks));
  const seconds = $derived(
    startedAt === null ? 0 : Math.max(0, Math.floor(((solvedAt ?? now) - startedAt) / 1000)),
  );
  /** Best times are kept per board size and the grade the puzzle actually got. */
  const timeKey = $derived(`starbattle:${puzzleLevel(puzzle)}:${puzzle.difficulty}`);
  const best = $derived(bestTimes[timeKey]);

  function puzzleLevel(p: Puzzle): Level {
    return (Object.keys(LEVELS) as Level[]).find((l) => LEVELS[l].size === p.size && LEVELS[l].stars === p.stars)!;
  }
  const starsPlaced = $derived(marks.filter((m) => m === 'star').length);

  /** Thick lines where a cell meets a different region (the board's own border is the outer edge). */
  const cellBorders = $derived(
    puzzle.regions.map((g, i) => {
      const { size, regions } = puzzle;
      const r = Math.floor(i / size), c = i % size;
      return {
        bt: r > 0 && regions[i - size] !== g,
        bb: r < size - 1 && regions[i + size] !== g,
        bl: c > 0 && regions[i - 1] !== g,
        br: c < size - 1 && regions[i + 1] !== g,
      };
    }),
  );

  /** Records the marks for undo, then applies a change. */
  function change(update: (next: Mark[]) => void) {
    if (solved || loading) return;
    const next = [...marks];
    update(next);
    if (next.every((m, i) => m === marks[i])) return;
    history = [...history, marks];
    marks = next;
    hint = null;
    if (startedAt === null) startedAt = now = performance.now();
    if (isSolved(puzzle, marks)) {
      solvedAt = performance.now();
      const time = Math.round(((solvedAt - startedAt) / 1000) * 10) / 10;
      // Best times only count puzzles solved without hints.
      lastWin = { seconds: time, best: !hintsUsed && (best === undefined || time < best) };
      if (!hintsUsed) onWin(timeKey, time);
    }
  }

  function undo() {
    if (!history.length || solved) return;
    marks = history[history.length - 1];
    history = history.slice(0, -1);
    hint = null;
  }

  function showHint() {
    if (solved || loading) return;
    const h = starHint(puzzle, marks, known);
    hint = h;
    hintsUsed++;
    if (startedAt === null) startedAt = now = performance.now();
    if (h.kind === 'empty') {
      const next = [...known];
      for (const i of h.targets) next[i] = true;
      known = next;
    }
  }

  function applyHint() {
    const h = hint;
    if (!h) return;
    change((next) => {
      for (const i of h.targets) next[i] = h.kind === 'wrong' ? 'empty' : h.kind === 'empty' ? 'dot' : 'star';
    });
    hint = null;
  }

  const HINT_ACTIONS: Record<StarHint['kind'], string> = {
    wrong: 'Clear it',
    star: 'Place the star',
    empty: 'Dot them',
    reveal: 'Place the star',
  };
  const hintFocus = $derived(new Set(hint?.focus ?? []));
  const hintTargets = $derived(new Set(hint?.targets ?? []));

  function clearAll() {
    change((next) => next.fill('empty'));
  }

  const CYCLE: Record<Mark, Mark> = { empty: 'dot', dot: 'star', star: 'empty' };

  // Tap cycles a square. Dragging from an empty square dots every empty
  // square it passes; dragging from a dot clears dots.
  let drag: { start: number; paint: 'dot' | 'empty' | null; moved: boolean; before: Mark[] } | null = null;

  function cellAt(e: PointerEvent): number | null {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-i]');
    return el ? Number(el.dataset.i) : null;
  }

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 || solved || loading) return;
    const i = cellAt(e);
    if (i === null) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const m = marks[i];
    drag = { start: i, paint: m === 'empty' ? 'dot' : m === 'dot' ? 'empty' : null, moved: false, before: marks };
  }

  function onPointerMove(e: PointerEvent) {
    if (!drag || drag.paint === null) return;
    const i = cellAt(e);
    if (i === null || (i === drag.start && !drag.moved)) return;
    const paint = drag.paint;
    const from = paint === 'dot' ? 'empty' : 'dot';
    if (!drag.moved) {
      drag.moved = true;
      history = [...history, drag.before];
      if (startedAt === null) startedAt = now = performance.now();
    }
    // Painting is one undo step, so it skips change().
    const next = [...marks];
    for (const j of [drag.start, i]) if (next[j] === from) next[j] = paint;
    marks = next;
  }

  function onPointerUp() {
    if (!drag) return;
    const { start, moved } = drag;
    drag = null;
    if (!moved) change((next) => (next[start] = CYCLE[next[start]]));
  }

  function onContextMenu(e: MouseEvent) {
    e.preventDefault();
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-i]');
    if (!el) return;
    const i = Number(el.dataset.i);
    change((next) => (next[i] = next[i] === 'star' ? 'empty' : 'star'));
  }
</script>

<div class="game">
  <div class="bar">
    <div class="pickers">
      <div class="group" role="group" aria-label="Board size">
        {#each Object.entries(LEVELS) as [id, l] (id)}
          <button class={{ on: id === level }} onclick={() => newPuzzle(id as Level)}>{l.label}</button>
        {/each}
      </div>
      <div class="group" role="group" aria-label="Difficulty">
        {#each Object.entries(DIFFICULTIES) as [id, label] (id)}
          <button class={{ on: id === difficulty }} onclick={() => newPuzzle(level, id as Difficulty)}>{label}</button>
        {/each}
      </div>
    </div>
    <div class="stats">
      <span title="Stars placed">★ {starsPlaced}/{puzzle.size * puzzle.stars}</span>
      <span title="Time">⏱ {seconds}s</span>
      {#if best !== undefined}<span class="best" title="Your best time">Best {best}s</span>{/if}
    </div>
    <div class="group">
      <button onclick={undo} disabled={!history.length || solved}>↶ Undo</button>
      <button onclick={clearAll} disabled={solved || marks.every((m) => m === 'empty')}>Clear</button>
      <button onclick={showHint} disabled={solved || loading}>💡 Hint</button>
      <button onclick={() => newPuzzle()}>New puzzle</button>
    </div>
  </div>

  {#if hint && !solved && !loading}
    <div class={['hint-box', hint.kind]} role="status">
      <p>💡 {hint.text}</p>
      <div class="hint-actions">
        <button class="primary" onclick={applyHint}>{hint.kind === 'empty' && hint.targets.length === 1 ? 'Dot it' : HINT_ACTIONS[hint.kind]}</button>
        <button onclick={showHint}>Next hint</button>
        <button onclick={() => (hint = null)}>Close</button>
      </div>
    </div>
  {:else}
  <p class="hint">
    {#if loading}
      Making a puzzle…
    {:else if solved}
      <b>Solved!</b> {lastWin?.seconds}s{lastWin?.best ? ', a new best!' : '.'}
      {#if hintsUsed}With {hintsUsed} hint{hintsUsed > 1 ? 's' : ''} (best times only count puzzles solved without hints).{/if}
    {:else}
      {#if puzzle.difficulty !== difficulty}
        <i>This one came out {DIFFICULTIES[puzzle.difficulty]}.</i>
      {/if}
      Place <b>{puzzle.stars === 1 ? 'one star' : `${puzzle.stars} stars`}</b> in every row, column and outlined area.
      Stars can't touch, not even diagonally. Tap once for a dot (no star here), twice for a star. Drag to dot
      lots of squares; right-click places a star.
    {/if}
  </p>
  {/if}

  <div class="scroll">
    <div
      class={['board', { solved, loading }]}
      style:--size={puzzle.size}
      role="grid"
      aria-label="Star Battle board"
      tabindex="-1"
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={onPointerUp}
      oncontextmenu={onContextMenu}
    >
      {#each marks as mark, i (i)}
        <div
          class={[
            'cell',
            `mark-${mark}`,
            cellBorders[i],
            { bad: mistakes.has(i), 'hint-focus': hintFocus.has(i), 'hint-target': hintTargets.has(i) },
          ]}
          style:background-color={REGION_COLORS[puzzle.regions[i] % REGION_COLORS.length].fill}
          data-i={i}
          role="gridcell"
          aria-label={mark === 'star' ? 'star' : mark === 'dot' ? 'no star' : 'empty'}
        >
          {#if mark === 'star'}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" />
            </svg>
          {:else if mark === 'dot'}
            <span class="dot"></span>
          {/if}
        </div>
      {/each}
    </div>
  </div>
</div>

<style>
  .game {
    display: flex;
    flex-direction: column;
    height: 100%;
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
    gap: 0.4rem;
    align-items: center;
  }
  .hint-box {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    margin: 0;
    padding: 0.5rem 0.75rem;
    border: 2px solid var(--ink);
    border-radius: 0.75rem;
    background: #fff6d6;
  }
  .hint-box.wrong {
    background: #ffe3df;
  }
  .hint-box p {
    flex: 1 1 20rem;
    margin: 0;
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
    background-image: linear-gradient(rgb(70 130 255 / 0.3), rgb(70 130 255 / 0.3));
  }
  .cell.hint-target {
    box-shadow: inset 0 0 0 3px #f08a24;
  }
  .pickers {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
  }
  .board.loading {
    opacity: 0.4;
    pointer-events: none;
  }
  .stats {
    gap: 1rem;
    font-weight: bold;
    font-variant-numeric: tabular-nums;
  }
  .best {
    color: #c78a1c;
  }
  button.on {
    background: #ffe08a;
  }
  .hint {
    margin: 0;
    font-size: 0.9rem;
    min-height: 2.4em;
  }
  .scroll {
    flex: 1;
    overflow: auto;
    display: flex;
  }
  .board {
    --cell: clamp(30px, calc((100vw - 3rem) / var(--size)), 54px);
    display: grid;
    grid-template-columns: repeat(var(--size), var(--cell));
    grid-auto-rows: var(--cell);
    margin: auto;
    border: 3px solid var(--ink);
    border-radius: 10px;
    overflow: hidden;
    box-shadow: 3px 3px 0 var(--ink);
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    outline: none;
  }
  .cell {
    box-sizing: border-box;
    display: grid;
    place-items: center;
    border: 1px solid rgb(43 43 43 / 0.18);
  }
  .cell.bt { border-top: 3px solid var(--ink); }
  .cell.bb { border-bottom: 3px solid var(--ink); }
  .cell.bl { border-left: 3px solid var(--ink); }
  .cell.br { border-right: 3px solid var(--ink); }
  svg {
    width: 72%;
    height: 72%;
    fill: #ffd23f;
    stroke: var(--ink);
    stroke-width: 1.6;
    stroke-linejoin: round;
  }
  .cell.bad svg {
    fill: #ff7a8a;
  }
  .cell.bad {
    box-shadow: inset 0 0 0 3px #e0405a;
  }
  .dot {
    width: 22%;
    height: 22%;
    border-radius: 50%;
    background: rgb(43 43 43 / 0.55);
  }
  .board.solved {
    cursor: default;
  }
  .board.solved svg {
    animation: bounce 0.6s ease-out;
  }
  @keyframes bounce {
    40% { transform: scale(1.3); }
  }
</style>
