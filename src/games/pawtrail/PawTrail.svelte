<script lang="ts">
  import { onDestroy } from 'svelte';
  import { nextPuzzle, prefetch } from '../../lib/puzzles';
  import { pawHint, type PawHint } from './hints';
  import { DIFFICULTIES, LEVELS, along, generate, type Difficulty, type Level, type Puzzle } from './logic';

  /** 4×4 boards never need the hardest reasoning. */
  const allowed = (l: Level, d: Difficulty) => !(l === 'small' && d === 'hard');

  let {
    bestTimes,
    onWin,
  }: {
    bestTimes: Record<string, number>;
    /** Called once per solved puzzle, with its best-time key and the time in seconds. */
    onWin: (key: string, seconds: number) => void;
  } = $props();

  const TINTS = ['#ffdfe5', '#d8e4ff', '#fff4b8', '#e7dafc', '#cdeeea', '#ffe9c7', '#dff3c9', '#fbdcf0'];

  /** The settings picked; the puzzle on show keeps its own until a new one arrives. */
  let level = $state<Level>('small');
  let difficulty = $state<Difficulty>('easy');
  const first = generate('small', 'easy');
  prefetch({ game: 'pawtrail', level: 'small', difficulty: 'easy' });
  let puzzleLevel = $state<Level>('small');
  let loading = $state(false);
  let request = 0;
  let puzzle = $state<Puzzle>(first);
  /** The square each square links to, or -1. */
  let next = $state<number[]>(new Array(first.size * first.size).fill(-1));
  let history = $state<number[][]>([]);
  let selected = $state<number | null>(null);
  let message = $state('');
  /** The hint on show, if any. */
  let hint = $state<PawHint | null>(null);
  /** Links earlier hints ruled out, as "from>to". */
  let banned = $state(new Set<string>());
  let startedAt = $state<number | null>(null);
  let solvedAt = $state<number | null>(null);
  let now = $state(performance.now());
  let hintsUsed = $state(0);
  let lastWin = $state<{ seconds: number; best: boolean } | null>(null);

  const ticker = setInterval(() => (now = performance.now()), 250);
  onDestroy(() => clearInterval(ticker));

  const size = $derived(puzzle.size);
  const n = $derived(size * size);
  const solved = $derived(solvedAt !== null);
  const seconds = $derived(startedAt === null ? 0 : Math.max(0, Math.floor(((solvedAt ?? now) - startedAt) / 1000)));
  const timeKey = $derived(`pawtrail:${puzzleLevel}:${puzzle.difficulty}`);
  const best = $derived(bestTimes[timeKey]);
  const reach = $derived(new Set(selected === null ? [] : along(size, selected, puzzle.arrows[selected])));

  /**
   * Linked runs of squares. A run that includes a shown number gets numbers
   * for every square; other runs get a tint so you can tell them apart.
   */
  const runs = $derived.by(() => {
    const prev = new Array(n).fill(-1);
    next.forEach((j, i) => j >= 0 && (prev[j] = i));
    const number = new Array(n).fill(0);
    const tint: (string | null)[] = new Array(n).fill(null);
    const clash = new Set<number>();
    let colour = 0;
    for (let head = 0; head < n; head++) {
      if (prev[head] !== -1 || (next[head] === -1 && !puzzle.given[head])) continue;
      const run: number[] = [];
      for (let i = head; i !== -1 && run.length <= n; i = next[i]) run.push(i);
      // Anchor the run on its first shown number; flag any that disagree.
      const k = run.findIndex((i) => puzzle.given[i]);
      if (k >= 0) {
        const base = puzzle.given[run[k]] - k;
        run.forEach((i, j) => {
          number[i] = base + j;
          if (puzzle.given[i] && puzzle.given[i] !== base + j) clash.add(i);
          if (base + j < 1 || base + j > n) clash.add(i);
        });
      } else if (run.length > 1) {
        const t = TINTS[colour++ % TINTS.length];
        run.forEach((i) => (tint[i] = t));
      }
    }
    return { number, tint, clash };
  });

  async function newPuzzle(l: Level = level, d: Difficulty = difficulty) {
    if (!allowed(l, d)) d = 'medium';
    level = l;
    difficulty = d;
    const mine = ++request;
    loading = true;
    const fresh = await nextPuzzle({ game: 'pawtrail', level: l, difficulty: d });
    if (mine !== request) return; // a newer request replaced this one
    loading = false;
    puzzleLevel = l;
    puzzle = fresh;
    next = new Array(puzzle.size * puzzle.size).fill(-1);
    history = [];
    selected = null;
    active = null;
    message = '';
    hint = null;
    banned = new Set();
    startedAt = null;
    solvedAt = null;
    hintsUsed = 0;
    lastWin = null;
  }

  function commit(updated: number[]) {
    history = [...history, next];
    next = updated;
    hint = null;
    if (startedAt === null) startedAt = now = performance.now();
    if (puzzle.trail.every((i, k) => k === n - 1 || next[i] === puzzle.trail[k + 1])) {
      solvedAt = performance.now();
      selected = null;
      const time = Math.round(((solvedAt - startedAt) / 1000) * 10) / 10;
      lastWin = { seconds: time, best: !hintsUsed && (best === undefined || time < best) };
      if (!hintsUsed) onWin(timeKey, time);
    }
  }

  /** Links a → b, replacing any link out of a or into b. */
  function link(a: number, b: number): boolean {
    if (!along(size, a, puzzle.arrows[a]).includes(b)) return false;
    // No loops: b's run mustn't lead back to a.
    for (let i = b, steps = 0; i !== -1 && steps <= n; i = next[i], steps++) {
      if (i === a) {
        message = 'That would make a loop.';
        return true;
      }
    }
    commit(next.map((j, i) => (i === a ? b : j === b ? -1 : j)));
    active = b;
    message = '';
    return true;
  }

  function unlink(a: number) {
    if (next[a] === -1) return;
    commit(next.map((j, i) => (i === a ? -1 : j)));
  }

  function choose(i: number) {
    if (solved) return;
    if (selected === null) {
      selected = puzzle.arrows[i] >= 0 ? i : null;
    } else if (i === selected) {
      unlink(i);
      selected = null;
    } else if (link(selected, i)) {
      selected = puzzle.arrows[i] >= 0 && next[i] === -1 ? i : null;
    } else {
      selected = puzzle.arrows[i] >= 0 ? i : null;
    }
  }

  // Drag from one square to another to link them.
  let dragFrom: number | null = null;
  function squareAt(e: PointerEvent): number | null {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-i]');
    return el ? Number(el.dataset.i) : null;
  }
  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    dragFrom = squareAt(e);
  }
  function onPointerUp(e: PointerEvent) {
    const from = dragFrom;
    dragFrom = null;
    const to = squareAt(e);
    if (from === null || to === null) return;
    if (from === to) choose(to);
    else if (!solved && puzzle.arrows[from] >= 0) {
      selected = from;
      choose(to);
    }
  }

  function undo() {
    if (!history.length || solved) return;
    next = history[history.length - 1];
    history = history.slice(0, -1);
  }

  function showHint() {
    if (solved || loading) return;
    const h = pawHint(puzzle, next, banned);
    hint = h;
    hintsUsed++;
    selected = null;
    message = '';
    if (startedAt === null) startedAt = now = performance.now();
    if (h.kind === 'ruleout') banned = new Set([...banned, `${h.link[0]}>${h.link[1]}`]);
  }

  function applyHint() {
    const h = hint;
    if (!h) return;
    const [a, b] = h.link;
    if (h.kind === 'wrong') unlink(a);
    else if (h.kind !== 'ruleout') link(a, b);
    hint = null;
  }

  const HINT_ACTIONS: Record<PawHint['kind'], string> = {
    wrong: 'Remove it',
    place: 'Link them',
    reveal: 'Link them',
    ruleout: 'Got it',
  };
  const hintFocus = $derived(new Set(hint?.focus ?? []));
  const hintEnds = $derived(new Set(hint?.link ?? []));


  /** The square being worked on (selected, or the last one linked to). Links in and out of it show strongly. */
  let active = $state<number | null>(null);
  const activeRun = $derived.by(() => {
    const from = selected ?? active;
    if (from === null) return new Set<number>();
    return new Set(next.flatMap((j, i) => (i === from || j === from ? [i] : [])));
  });

  const center = (i: number) => [(i % size) + 0.5, Math.floor(i / size) + 0.5];
  /**
   * A curve with an arrowhead for each link. Curves bend to the left of their
   * direction, more for longer jumps, so they miss the arrows they pass and
   * links along the same line don't sit on top of each other.
   */
  /** A curve with an arrowhead from square a to square b. */
  function curve(a: number, b: number) {
      const [x1, y1] = center(a), [x2, y2] = center(b);
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
      const bend = 0.22 + 0.1 * len;
      const qx = (x1 + x2) / 2 + uy * bend, qy = (y1 + y2) / 2 - ux * bend;
      const toward = (x: number, y: number, tx: number, ty: number, d: number) => {
        const l = Math.hypot(tx - x, ty - y);
        return [x + ((tx - x) / l) * d, y + ((ty - y) / l) * d];
      };
      const [sx, sy] = toward(x1, y1, qx, qy, 0.28);
      const [ex, ey] = toward(x2, y2, qx, qy, 0.26);
      // Arrowhead along the curve's end tangent.
      const tl = Math.hypot(ex - qx, ey - qy);
      const tx = (ex - qx) / tl, ty = (ey - qy) / tl;
      const head = [
        [ex + tx * 0.04, ey + ty * 0.04],
        [ex - tx * 0.16 - ty * 0.1, ey - ty * 0.16 + tx * 0.1],
        [ex - tx * 0.16 + ty * 0.1, ey - ty * 0.16 - tx * 0.1],
      ];
      const [lx, ly] = [ex - tx * 0.1, ey - ty * 0.1];
      // The curve's midpoint, for marking a ruled-out link.
      const mid = [0.25 * sx + 0.5 * qx + 0.25 * lx, 0.25 * sy + 0.5 * qy + 0.25 * ly];
      return { a, d: `M${sx} ${sy} Q${qx} ${qy} ${lx} ${ly}`, head: head.map((p) => p.join(',')).join(' '), mid };
  }
  const links = $derived(next.flatMap((b, a) => (b === -1 ? [] : [curve(a, b)])));
  /**
   * Links hints have ruled out, drawn faintly with a cross, while the square
   * they start from still has no link out.
   */
  const bannedLinks = $derived(
    [...banned].flatMap((key) => {
      const [a, b] = key.split('>').map(Number);
      return next[a] === -1 ? [{ key, ...curve(a, b) }] : [];
    }),
  );
  /** The link a hint is about, drawn dashed. */
  const hintLink = $derived(hint && !solved ? curve(hint.link[0], hint.link[1]) : null);
  /** A trial hint's chain of supposed and forced links, numbered in order. */
  const hintChain = $derived(
    hint?.chain && !solved
      ? hint.chain.map(([a, b], k) => ({ key: `${a}>${b}`, step: k + 1, ...curve(a, b) }))
      : [],
  );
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
      <span title="Links made">🐾 {next.filter((j) => j >= 0).length}/{n - 1}</span>
      <span title="Time">⏱ {seconds}s</span>
      {#if best !== undefined}<span class="best" title="Your best time">Best {best}s</span>{/if}
    </div>
    <div class="group">
      <button onclick={undo} disabled={!history.length || solved}>↶ Undo</button>
      <button onclick={showHint} disabled={solved || loading}>💡 Hint</button>
      <button onclick={() => newPuzzle()}>New puzzle</button>
    </div>
  </div>

  {#if hint && !solved && !loading}
    <div class={['hint-box', hint.kind]} role="status">
      <p>💡 {hint.text}</p>
      <div class="hint-actions">
        <button class="primary" onclick={applyHint}>{HINT_ACTIONS[hint.kind]}</button>
        <button onclick={showHint}>Next hint</button>
        {#if hint.kind !== 'ruleout'}<button onclick={() => (hint = null)}>Close</button>{/if}
      </div>
    </div>
  {:else}
  <p class="hint">
    {#if loading}
      Making a puzzle…
    {:else if solved}
      <b>Solved!</b> The cat found the fish in {lastWin?.seconds}s{lastWin?.best ? ', a new best!' : '.'}
      {#if hintsUsed}With {hintsUsed} hint{hintsUsed > 1 ? 's' : ''} (best times only count puzzles solved without hints).{/if}
    {:else if message}
      💡 {message}
    {:else}
      {#if puzzle.difficulty !== difficulty}<i>This one came out {DIFFICULTIES[puzzle.difficulty]}.</i>{/if}
      Lead the cat (square 1) to the fish through every square once. From each square, step to any square its arrow
      points at, near or far. Tap a square, then the square to go to (or drag between them). Tap a square twice to
      unlink it.
    {/if}
  </p>
  {/if}

  <div class="scroll">
    <div
      class={['board', { solved, loading }]}
      style:--n={size}
      role="grid"
      aria-label="Paw Trail board"
      tabindex="-1"
      onpointerdown={onPointerDown}
      onpointerup={onPointerUp}
    >
      {#each puzzle.arrows as d, i (i)}
        <div
          class={[
            'sq',
            {
              sel: selected === i,
              reach: reach.has(i),
              'hint-focus': hintFocus.has(i),
              'hint-end': hintEnds.has(i),
              stranded: hint?.stranded === i,
              clash: runs.clash.has(i),
              given: !!puzzle.given[i],
            },
          ]}
          style:background={runs.tint[i] ?? undefined}
          data-i={i}
          role="gridcell"
          aria-label={runs.number[i] ? `square ${runs.number[i]}` : 'square'}
        >
          {#if d >= 0}
            <svg viewBox="-1 -1 2 2" style:transform={`rotate(${d * 45}deg)`} aria-hidden="true">
              <path d="M0 -0.62 L0.36 -0.16 L0.12 -0.16 L0.12 0.6 L-0.12 0.6 L-0.12 -0.16 L-0.36 -0.16 Z" />
            </svg>
          {:else}
            <span class="fish" aria-hidden="true">🐟</span>
          {/if}
          {#if runs.number[i] || puzzle.given[i]}
            <span class="number">{puzzle.given[i] === 1 ? '🐱' : ''}{runs.number[i] || puzzle.given[i]}</span>
          {/if}
        </div>
      {/each}
      <svg class="links" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {#if !solved}
          {#each links as l (l.a)}
            <g class={{ strong: activeRun.has(l.a) }}>
              <path d={l.d} />
              <polygon points={l.head} />
            </g>
          {/each}
        {/if}
        {#if !solved}
          {#each bannedLinks as l (l.key)}
            <g class="banned">
              <path d={l.d} />
              <polygon points={l.head} />
              <path class="cross" d={`M${l.mid[0] - 0.1} ${l.mid[1] - 0.1} l0.2 0.2 m0 -0.2 l-0.2 0.2`} />
            </g>
          {/each}
        {/if}
        {#each hintChain as l (l.key)}
          <g class="chain">
            <path d={l.d} />
            <polygon points={l.head} />
            <circle cx={l.mid[0]} cy={l.mid[1]} r="0.13" />
            <text x={l.mid[0]} y={l.mid[1]}>{l.step}</text>
          </g>
        {/each}
        {#if hintLink && hint}
          <g class={['hinted', hint.kind]}>
            <path d={hintLink.d} />
            <polygon points={hintLink.head} />
          </g>
        {/if}
      </svg>
    </div>
  </div>
</div>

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
    position: relative;
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    width: min(100%, 32rem, max(16rem, calc(100dvh - 13rem)));
    aspect-ratio: 1;
    border: 3px solid var(--ink);
    border-radius: 0.75rem;
    overflow: hidden;
    background: #fffaf0;
    box-shadow: 4px 4px 0 var(--ink);
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    outline: none;
  }
  .sq {
    position: relative;
    display: grid;
    place-items: center;
    border: 1px solid rgb(43 43 43 / 0.18);
    cursor: pointer;
  }
  .sq svg {
    width: 52%;
    height: 52%;
    fill: rgb(43 43 43 / 0.75);
  }
  .fish {
    font-size: calc(min(100vw, 32rem) / var(--n) * 0.4);
  }
  .sq.hint-focus {
    box-shadow: inset 0 0 0 3px #4a82ff;
  }
  .sq.hint-end {
    box-shadow: inset 0 0 0 3px #7a52d6;
  }
  .links g.chain {
    opacity: 1;
  }
  .links g.chain path {
    fill: none;
    stroke: #7a52d6;
    stroke-width: 0.045;
    stroke-dasharray: 0.02 0.07;
    stroke-linecap: round;
  }
  .links g.chain polygon,
  .links g.chain circle {
    fill: #7a52d6;
  }
  .links g.chain text {
    fill: white;
    font-size: 0.17px;
    font-weight: 800;
    text-anchor: middle;
    dominant-baseline: central;
  }
  .sq.stranded {
    box-shadow: inset 0 0 0 3px #d8443c;
    background-image: linear-gradient(rgb(216 68 60 / 0.15), rgb(216 68 60 / 0.15));
  }
  .links g.banned {
    opacity: 0.55;
  }
  .links .banned path {
    stroke: #d8443c;
    stroke-width: 0.04;
    stroke-dasharray: 0.06 0.08;
  }
  .links .banned polygon {
    fill: #d8443c;
  }
  .links .banned path.cross {
    stroke-width: 0.07;
    stroke-dasharray: none;
  }
  .links g.hinted {
    opacity: 1;
  }
  .links .hinted path {
    stroke: #7a52d6;
    stroke-dasharray: 0.12 0.1;
  }
  .links .hinted polygon {
    fill: #7a52d6;
  }
  .links .hinted.wrong path,
  .links .hinted.ruleout path {
    stroke: #d8443c;
  }
  .links .hinted.wrong polygon,
  .links .hinted.ruleout polygon {
    fill: #d8443c;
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
  .sq.sel {
    box-shadow: inset 0 0 0 3px #f08a24;
  }
  .sq.reach::after {
    content: '';
    position: absolute;
    inset: 18%;
    border: 2px dashed #f08a24;
    border-radius: 50%;
    pointer-events: none;
  }
  .number {
    position: absolute;
    top: 3%;
    left: 6%;
    font-size: calc(min(100vw, 32rem) / var(--n) * 0.2);
    font-weight: 700;
    color: #3b6fd4;
  }
  .given .number {
    color: var(--ink);
    font-weight: 800;
  }
  .clash .number {
    color: #d8443c;
  }
  .links {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .links g {
    opacity: 0.3;
  }
  .links g.strong {
    opacity: 0.9;
  }
  .links path {
    fill: none;
    stroke: #f08a24;
    stroke-width: 0.06;
    stroke-linecap: round;
  }
  .links polygon {
    fill: #f08a24;
  }
  .solved .sq {
    background: #e6f5df !important;
  }
</style>
