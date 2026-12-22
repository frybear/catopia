<script lang="ts">
  import { onDestroy } from 'svelte';
  import { nextPuzzle, prefetch } from '../../lib/puzzles';
  import { DIFFICULTIES, LEVELS, counts, generate, slotsFor, type Difficulty, type Level, type Puzzle } from './logic';

  /** Every size can be every difficulty. */
  const allowed = (_l: Level, _d: Difficulty) => true;

  let {
    bestTimes,
    onWin,
  }: {
    bestTimes: Record<string, number>;
    /** Called once per solved puzzle, with its best-time key and the time in seconds. */
    onWin: (key: string, seconds: number) => void;
  } = $props();

  /** The settings picked; the puzzle on show keeps its own until a new one arrives. */
  let level = $state<Level>('small');
  let difficulty = $state<Difficulty>('easy');
  const first = generate('small', 'easy');
  prefetch({ game: 'pointers', level: 'small', difficulty: 'easy' });
  let puzzleLevel = $state<Level>('small');
  let loading = $state(false);
  let request = 0;
  let puzzle = $state<Puzzle>(first);
  /** The player's arrows per ring square (DIRS index), or -1. */
  let arrows = $state<number[]>([...first.given]);
  let history = $state<number[][]>([]);
  let startedAt = $state<number | null>(null);
  let solvedAt = $state<number | null>(null);
  let now = $state(performance.now());
  let hintsUsed = $state(0);
  let message = $state('');
  /** The ring square last touched, to show where its arrow points. */
  let focus = $state<number | null>(null);
  let flash = $state<number | null>(null);
  let lastWin = $state<{ seconds: number; best: boolean } | null>(null);

  const ticker = setInterval(() => (now = performance.now()), 250);
  onDestroy(() => clearInterval(ticker));

  const size = $derived(puzzle.size);
  const slots = $derived(slotsFor(size));
  const current = $derived(counts(size, arrows));
  const solved = $derived(solvedAt !== null);
  const seconds = $derived(startedAt === null ? 0 : Math.max(0, Math.floor(((solvedAt ?? now) - startedAt) / 1000)));
  const timeKey = $derived(`pointers:${puzzleLevel}:${puzzle.difficulty}`);
  const best = $derived(bestTimes[timeKey]);
  const placed = $derived(arrows.filter((d) => d >= 0).length);
  /** Grid squares the focused arrow points at. */
  const lit = $derived.by(() => {
    if (focus === null || arrows[focus] < 0) return new Set<number>();
    const s = slots[focus];
    return new Set(s.hits[s.options.indexOf(arrows[focus])]);
  });

  async function newPuzzle(l: Level = level, d: Difficulty = difficulty) {
    if (!allowed(l, d)) d = 'medium';
    level = l;
    difficulty = d;
    const mine = ++request;
    loading = true;
    const fresh = await nextPuzzle({ game: 'pointers', level: l, difficulty: d });
    if (mine !== request) return; // a newer request replaced this one
    loading = false;
    puzzleLevel = l;
    puzzle = fresh;
    arrows = [...puzzle.given];
    history = [];
    startedAt = null;
    solvedAt = null;
    hintsUsed = 0;
    message = '';
    focus = null;
    lastWin = null;
  }

  function set(k: number, d: number) {
    if (solved || puzzle.given[k] >= 0 || arrows[k] === d) return;
    history = [...history, arrows];
    arrows = arrows.map((x, j) => (j === k ? d : x));
    message = '';
    if (startedAt === null) startedAt = now = performance.now();
    if (arrows.every((x) => x >= 0) && counts(size, arrows).every((n, i) => n === puzzle.numbers[i])) {
      solvedAt = performance.now();
      const time = Math.round(((solvedAt - startedAt) / 1000) * 10) / 10;
      lastWin = { seconds: time, best: !hintsUsed && (best === undefined || time < best) };
      if (!hintsUsed) onWin(timeKey, time);
    }
  }

  /** Tap: next direction (then empty). Right-click or `back`: the previous one. */
  function cycle(k: number, back = false) {
    focus = k;
    const opts = [-1, ...slots[k].options];
    const at = opts.indexOf(arrows[k]);
    set(k, opts[(at + (back ? opts.length - 1 : 1)) % opts.length]);
  }

  function undo() {
    if (!history.length || solved) return;
    arrows = history[history.length - 1];
    history = history.slice(0, -1);
  }

  function hint() {
    if (solved || loading) return;
    hintsUsed++;
    const wrong = arrows.findIndex((d, k) => d >= 0 && d !== puzzle.solution[k]);
    const k = wrong >= 0 ? wrong : arrows.findIndex((d) => d < 0);
    if (k < 0) return;
    set(k, puzzle.solution[k]);
    focus = flash = k;
    message = wrong >= 0 ? 'That arrow was pointing the wrong way, so I turned it.' : 'Here’s one arrow of the answer.';
    setTimeout(() => flash === k && (flash = null), 900);
  }

  /** What sits at each board position, ring included: a number square, a ring square, or a corner. */
  const layout = $derived.by(() => {
    const ringAt = new Map(slots.map((s, k) => [(s.r + 1) * (size + 2) + (s.c + 1), k]));
    return Array.from({ length: (size + 2) * (size + 2) }, (_, p) => {
      const r = Math.floor(p / (size + 2)) - 1, c = (p % (size + 2)) - 1;
      if (r >= 0 && r < size && c >= 0 && c < size) return { kind: 'num' as const, i: r * size + c };
      const k = ringAt.get(p);
      return k === undefined ? { kind: 'corner' as const } : { kind: 'slot' as const, k };
    });
  });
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
          <button
            class={{ on: id === difficulty }}
            disabled={!allowed(level, id as Difficulty)}
            title={allowed(level, id as Difficulty) ? undefined : 'This size is too small to be hard'}
            onclick={() => newPuzzle(level, id as Difficulty)}>{label}</button
          >
        {/each}
      </div>
    </div>
    <div class="stats">
      <span title="Arrows placed">➚ {placed}/{slots.length}</span>
      <span title="Time">⏱ {seconds}s</span>
      {#if best !== undefined}<span class="best" title="Your best time">Best {best}s</span>{/if}
    </div>
    <div class="group">
      <button onclick={undo} disabled={!history.length || solved}>↶ Undo</button>
      <button onclick={hint} disabled={solved || loading}>💡 Hint</button>
      <button onclick={() => newPuzzle()}>New puzzle</button>
    </div>
  </div>

  <p class="hint">
    {#if loading}
      Making a puzzle…
    {:else if solved}
      <b>Solved!</b> {lastWin?.seconds}s{lastWin?.best ? ', a new best!' : '.'}
      {#if hintsUsed}With {hintsUsed} hint{hintsUsed > 1 ? 's' : ''} (best times only count puzzles solved without hints).{/if}
    {:else if message}
      💡 {message}
    {:else}
      {#if puzzle.difficulty !== difficulty}<i>This one came out {DIFFICULTIES[puzzle.difficulty]}.</i>{/if}
      Put an arrow in every square around the edge, pointing into the grid (straight or diagonally). Each number says
      how many arrows point at it, from any distance. Tap a square to turn its arrow (right-click turns it back).
    {/if}
  </p>

  <div class="scroll">
    <div class={['board', { solved, loading }]} style:--n={size + 2} role="grid" aria-label="Pointers board">
      {#each layout as cell, p (p)}
        {#if cell.kind === 'num'}
          {@render number(cell.i)}
        {:else if cell.kind === 'slot'}
          {@render slot(cell.k)}
        {:else}
          <div class="corner"></div>
        {/if}
      {/each}
    </div>
  </div>
</div>

{#snippet number(i: number)}
          <div
            class={[
              'num',
              {
                met: current[i] === puzzle.numbers[i],
                over: current[i] > puzzle.numbers[i],
                lit: lit.has(i),
              },
            ]}
            role="gridcell"
            aria-label={`${puzzle.numbers[i]}, ${current[i]} pointing`}
          >
            {puzzle.numbers[i]}
          </div>
{/snippet}

{#snippet slot(k: number)}
          <button
            class={['slot', { given: puzzle.given[k] >= 0, focus: focus === k, flash: flash === k }]}
            aria-label={arrows[k] < 0 ? 'empty edge square' : 'arrow'}
            onclick={() => cycle(k)}
            oncontextmenu={(e) => {
              e.preventDefault();
              cycle(k, true);
            }}
            onpointerenter={() => (focus = k)}
          >
            {#if arrows[k] >= 0}
              <svg viewBox="-1 -1 2 2" style:transform={`rotate(${arrows[k] * 45}deg)`} aria-hidden="true">
                <path d="M0 -0.7 L0.42 -0.15 L0.14 -0.15 L0.14 0.7 L-0.14 0.7 L-0.14 -0.15 L-0.42 -0.15 Z" />
              </svg>
            {/if}
          </button>
{/snippet}

<style>
  .game {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow-y: auto;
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
  }
  .scroll {
    /* Takes the board's full size; on short screens the page scrolls instead of cropping it. */
    flex: 1 0 auto;
    display: grid;
    place-items: center;
    padding-bottom: 0.5rem;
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
  .board {
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    gap: 4px;
    width: min(100%, 30rem, max(16rem, calc(100dvh - 13rem)));
    user-select: none;
    -webkit-user-select: none;
  }
  .board > * {
    aspect-ratio: 1;
    box-sizing: border-box;
  }
  .num {
    display: grid;
    place-items: center;
    border: 2px solid var(--ink);
    border-radius: 0.5rem;
    background: #fffaf0;
    font-weight: 800;
    font-size: calc(min(100vw, 30rem) / var(--n) * 0.42);
    transition: background 0.15s;
  }
  .num.lit {
    background: #dbe8ff;
  }
  .num.met {
    background: #d9f2d0;
  }
  .num.met.lit {
    background: #bfe3c8;
  }
  .num.over {
    background: #ffd6d1;
    color: #b3261e;
  }
  .slot {
    display: grid;
    place-items: center;
    padding: 0;
    border: 2px dashed rgb(43 43 43 / 0.35);
    border-radius: 50%;
    background: transparent;
    box-shadow: none;
    -webkit-tap-highlight-color: transparent;
  }
  .slot:active {
    transform: none;
  }
  .slot.focus {
    border-color: #5b8def;
  }
  .slot.given {
    border-style: solid;
    border-color: var(--ink);
    background: #eee5d3;
    cursor: default;
  }
  .slot.flash {
    background: #ffe08a;
  }
  .slot svg {
    width: 78%;
    height: 78%;
    fill: var(--ink);
    transition: transform 0.12s;
  }
  .solved .num {
    background: #d9f2d0;
  }
</style>
