<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { nextPuzzle, prefetch } from '../../lib/puzzles';
  import {
    DC,
    DIFFICULTIES,
    DR,
    HEARTS,
    LEVELS,
    blocker,
    freeArrows,
    generate,
    ownerMap,
    ray,
    type Arrow,
    type Board,
    type Difficulty,
    type Level,
    zoomiesHint,
  } from './logic';

  let {
    bestTimes,
    onWin,
  }: {
    bestTimes: Record<string, number>;
    /** Called once per cleared board, with its best-time key and the time in seconds. */
    onWin: (key: string, seconds: number) => void;
  } = $props();

  const COLORS = ['#f07a8c', '#f5a142', '#d9b52f', '#6cc070', '#3fb0ac', '#5b8def', '#9a7be0', '#e07ac0'];
  const COLOR_NAMES = ['pink', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'magenta'];
  const DIR_WORDS = ['up', 'right', 'down', 'left'];

  /** The settings picked; the board on show keeps its own until a new one arrives. */
  let level = $state<Level>('small');
  let difficulty = $state<Difficulty>('easy');
  const first = generate('small', 'easy');
  prefetch({ game: 'zoomies', level: 'small', difficulty: 'easy' });
  let board = $state<Board & { level: Level }>({ ...first, level: 'small' });
  let loading = $state(false);
  let request = 0;
  let puzzle = $state<Arrow[]>(first.arrows);
  /** Arrows still on the board (not counting ones flying off). */
  let present = $state<Arrow[]>([]);
  let hearts = $state(HEARTS);
  let startedAt = $state<number | null>(null);
  let solvedAt = $state<number | null>(null);
  let now = $state(performance.now());
  let hintsUsed = $state(0);
  let hinted = $state<number | null>(null);
  /** What the hint says, and the clear path it points out. */
  let hintText = $state('');
  let hintPath = $state<string | null>(null);
  /** Arrows that just got bumped into, to flash. */
  let hit = $state<number | null>(null);
  let lastWin = $state<{ seconds: number; best: boolean } | null>(null);

  const size = $derived(LEVELS[board.level].size);
  const owner = $derived(ownerMap(size, present));
  const lost = $derived(hearts <= 0);
  const solved = $derived(solvedAt !== null);
  const seconds = $derived(startedAt === null ? 0 : Math.max(0, Math.floor(((solvedAt ?? now) - startedAt) / 1000)));
  const timeKey = $derived(`zoomies:${board.level}:${board.difficulty}`);
  const best = $derived(bestTimes[timeKey]);

  const ticker = setInterval(() => (now = performance.now()), 250);
  onDestroy(() => {
    clearInterval(ticker);
    cancelAnimationFrame(frame);
  });

  function reset(arrows: Arrow[]) {
    puzzle = arrows;
    present = [...arrows];
    hearts = HEARTS;
    startedAt = null;
    solvedAt = null;
    hintsUsed = 0;
    hinted = null;
    hintText = '';
    hintPath = null;
    hit = null;
    lastWin = null;
    anims = {};
  }

  async function newPuzzle(l: Level = level, d: Difficulty = difficulty) {
    level = l;
    difficulty = d;
    const mine = ++request;
    loading = true;
    const next = await nextPuzzle({ game: 'zoomies', level: l, difficulty: d });
    if (mine !== request) return; // a newer request replaced this one
    loading = false;
    board = { ...next, level: l };
    reset(next.arrows);
  }

  // ---- animation -------------------------------------------------------------
  // Each moving arrow slides along a track: its own body, then the cells in
  // front of its head, then on past the edge. `p` is how many cells along it
  // has moved.

  interface Anim {
    arrow: Arrow;
    track: [number, number][];
    p: number;
    kind: 'exit' | 'bump';
    peak: number;
    t0: number;
    duration: number;
  }
  let anims = $state<Record<number, Anim>>({});
  let frame = 0;
  reset(first.arrows);

  const center = (i: number): [number, number] => [(i % size) + 0.5, Math.floor(i / size) + 0.5];

  function trackOf(a: Arrow): [number, number][] {
    const head = a.cells[a.cells.length - 1];
    const pts = a.cells.map(center);
    const ahead = ray(size, head, a.dir).map(center);
    const [hx, hy] = ahead.length ? ahead[ahead.length - 1] : center(head);
    const extra: [number, number][] = [];
    for (let k = 1; k <= a.cells.length + 1; k++) extra.push([hx + DC[a.dir] * k, hy + DR[a.dir] * k]);
    return [...pts, ...ahead, ...extra];
  }

  function animate() {
    const t = performance.now();
    let running = false;
    const next: Record<number, Anim> = {};
    for (const [id, a] of Object.entries(anims)) {
      const f = Math.min(1, (t - a.t0) / a.duration);
      const p = a.kind === 'exit' ? a.peak * f * f : a.peak * Math.sin(Math.PI * f);
      if (f < 1) {
        next[Number(id)] = { ...a, p };
        running = true;
      }
    }
    anims = next;
    if (running) frame = requestAnimationFrame(animate);
  }

  function startAnim(a: Arrow, kind: Anim['kind'], peak: number, duration: number) {
    anims = { ...anims, [a.id]: { arrow: a, track: trackOf(a), p: 0, kind, peak, t0: performance.now(), duration } };
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(animate);
  }

  /** Points along the track from index `from` to `to` (fractional). */
  function slice(track: [number, number][], from: number, to: number): [number, number][] {
    const at = (x: number): [number, number] => {
      const k = Math.min(track.length - 2, Math.max(0, Math.floor(x)));
      const f = x - k;
      return [track[k][0] + (track[k + 1][0] - track[k][0]) * f, track[k][1] + (track[k + 1][1] - track[k][1]) * f];
    };
    const pts = [at(from)];
    for (let k = Math.floor(from) + 1; k < to; k++) pts.push(track[k]);
    pts.push(at(to));
    return pts;
  }

  /** What to draw for an arrow: its line and its head triangle. */
  function shape(a: Arrow, anim: Anim | undefined) {
    const len = a.cells.length;
    const pts = anim ? slice(anim.track, anim.p, anim.p + len - 1) : a.cells.map(center);
    const [x, y] = pts[pts.length - 1];
    const dx = DC[a.dir], dy = DR[a.dir];
    const tip = [x + dx * 0.32, y + dy * 0.32];
    const back = [x - dx * 0.05, y - dy * 0.05];
    const head = [
      tip,
      [back[0] - dy * 0.3, back[1] + dx * 0.3],
      [back[0] + dy * 0.3, back[1] - dx * 0.3],
    ];
    return { line: pts.map((p) => p.join(',')).join(' '), head: head.map((p) => p.join(',')).join(' ') };
  }

  // ---- playing ---------------------------------------------------------------

  /** The arrow under the pointer, or -1. */
  function arrowAt(e: PointerEvent): number {
    const svg = e.currentTarget as SVGSVGElement;
    const r = svg.getBoundingClientRect();
    const c = Math.floor(((e.clientX - r.left) / r.width) * size);
    const row = Math.floor(((e.clientY - r.top) / r.height) * size);
    if (c < 0 || c >= size || row < 0 || row >= size) return -1;
    return owner[row * size + c];
  }

  // A quick tap sends an arrow (on release). Pressing and holding previews
  // it instead: its path, and the arrows in the way. Moving the finger (to
  // scroll a big board) cancels both.
  const HOLD_MS = 320;
  let press: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
  let preview = $state<number | null>(null);

  function onPointerDown(e: PointerEvent) {
    if (solved || lost || loading || e.button !== 0) return;
    const id = arrowAt(e);
    cancelPress();
    if (id === -1 || anims[id]) return;
    press = { id, x: e.clientX, y: e.clientY, timer: setTimeout(() => (preview = id), HOLD_MS) };
  }
  function onPointerMove(e: PointerEvent) {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress();
  }
  function onPointerUp() {
    const p = press;
    const wasPreview = preview !== null;
    cancelPress();
    if (p && !wasPreview) send(p.id);
  }
  function cancelPress() {
    if (press) clearTimeout(press.timer);
    press = null;
    preview = null;
  }

  /** The held arrow's path ahead, and the arrows on it (nearest first). */
  const previewInfo = $derived.by(() => {
    if (preview === null) return null;
    const arrow = present.find((a) => a.id === preview);
    if (!arrow) return null;
    const head = arrow.cells[arrow.cells.length - 1];
    const ahead = ray(size, head, arrow.dir);
    const inWay: number[] = [];
    for (const i of ahead) if (owner[i] !== -1 && owner[i] !== arrow.id && !inWay.includes(owner[i])) inWay.push(owner[i]);
    const [hx, hy] = center(head);
    const end = ahead.length ? center(ahead[ahead.length - 1]) : [hx, hy];
    const path = `M${hx} ${hy} L${end[0] + DC[arrow.dir] * 0.5} ${end[1] + DR[arrow.dir] * 0.5}`;
    return { id: arrow.id, inWay, path };
  });

  function send(id: number) {
    if (solved || lost || loading || anims[id]) return;
    const arrow = present.find((a) => a.id === id)!;
    if (startedAt === null) startedAt = now = performance.now();
    hinted = null;
    hintText = '';
    hintPath = null;
    const block = blocker(size, arrow, owner);
    if (block) {
      hearts--;
      hit = block.id;
      setTimeout(() => hit === block.id && (hit = null), 450);
      startAnim(arrow, 'bump', block.distance + 0.3, 300);
      return;
    }
    present = present.filter((a) => a.id !== id);
    const distance = ray(size, arrow.cells[arrow.cells.length - 1], arrow.dir).length + arrow.cells.length + 0.5;
    startAnim(arrow, 'exit', distance, Math.max(260, (distance / 16) * 1000));
    if (!present.length) {
      solvedAt = performance.now();
      const time = Math.round(((solvedAt - startedAt!) / 1000) * 10) / 10;
      lastWin = { seconds: time, best: !hintsUsed && (best === undefined || time < best) };
      if (!hintsUsed) onWin(timeKey, time);
    }
  }

  /** "the blue arrow pointing up (head in row 3, column 5)" */
  function describe(a: Arrow): string {
    const head = a.cells[a.cells.length - 1];
    return `the ${COLOR_NAMES[a.id % COLORS.length]} arrow pointing ${DIR_WORDS[a.dir]} (head in row ${Math.floor(head / size) + 1}, column ${(head % size) + 1})`;
  }

  function hint() {
    if (solved || lost || loading) return;
    const h = zoomiesHint(size, present);
    if (!h) return;
    hintsUsed++;
    hinted = h.arrow.id;
    const head = h.arrow.cells[h.arrow.cells.length - 1];
    const ahead = ray(size, head, h.arrow.dir);
    const [hx, hy] = center(head);
    const end = ahead.length ? center(ahead[ahead.length - 1]) : [hx, hy];
    hintPath = `M${hx} ${hy} L${end[0] + DC[h.arrow.dir] * 0.5} ${end[1] + DR[h.arrow.dir] * 0.5}`;
    const others = h.freeCount - 1;
    const now = others === 0 ? 'It’s the only arrow that can go right now.' : `${others === 1 ? 'One other arrow' : `${others} other arrows`} can go right now too.`;
    const opens = h.frees.length
      ? ` Sending it first also clears the way for ${h.frees.length === 1 ? describe(h.frees[0]) : `${h.frees.length} more arrows`}.`
      : '';
    // On a big board the arrow may be off screen.
    tick().then(() =>
      document.querySelector('.arrow.hinted')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }),
    );
    hintText = `Nothing sits in front of ${describe(h.arrow)} all the way to the edge (the dashed line), so it can zoom off. ${now}${opens}`;
  }

  /** Arrows to draw: the ones on the board, plus any still flying off. */
  const drawn = $derived(
    [
      ...present,
      ...Object.values(anims)
        .filter((a) => a.kind === 'exit')
        .map((a) => a.arrow),
    ].map((a) => ({ a, ...shape(a, anims[a.id]) })),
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
          <button class={{ on: id === difficulty }} onclick={() => newPuzzle(level, id as Difficulty)}>{label}</button>
        {/each}
      </div>
    </div>
    <div class="stats">
      <span class="hearts" title="Hearts left" aria-label={`${hearts} hearts left`}>
        {#each { length: HEARTS }, k (k)}<span class={{ gone: k >= hearts }}>❤</span>{/each}
      </span>
      <span title="Arrows left">➶ {present.length}</span>
      <span title="Time">⏱ {seconds}s</span>
      {#if best !== undefined}<span class="best" title="Your best time">Best {best}s</span>{/if}
    </div>
    <div class="group">
      <button onclick={hint} disabled={solved || lost || loading}>💡 Hint</button>
      <button onclick={() => reset(puzzle)} disabled={loading}>Restart</button>
      <button onclick={() => newPuzzle()}>New puzzle</button>
    </div>
  </div>

  <p class="hint">
    {#if loading}
      Making a board…
    {:else if solved}
      <b>Cleared!</b> {lastWin?.seconds}s{lastWin?.best ? ', a new best!' : '.'}
      {#if hintsUsed}With {hintsUsed} hint{hintsUsed > 1 ? 's' : ''} (best times only count boards cleared without hints).{/if}
    {:else if lost}
      <b>Out of hearts!</b> Restart this board or try a new one.
    {:else if previewInfo}
      {#if previewInfo.inWay.length}
        🔍 {previewInfo.inWay.length === 1 ? 'One arrow is' : `${previewInfo.inWay.length} arrows are`} in the way
        (the red one first). Let go to keep it where it is.
      {:else}
        🔍 Its path is clear: tap it to send it off. Let go to keep it where it is.
      {/if}
    {:else if hintText}
      💡 {hintText}
    {:else}
      {#if board.difficulty !== difficulty}<i>This one came out {DIFFICULTIES[board.difficulty]}.</i>{/if}
      Tap an arrow to send it zooming off the way it points. If another arrow is in the way, it bumps and you lose a
      heart. Press and hold an arrow to see what's in its way. Clear the board!
    {/if}
  </p>

  <div class="scroll">
    <svg
      class={['board', { done: solved || lost, loading, previewing: !!previewInfo }]}
      style:--n={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="Arrow board"
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={cancelPress}
      onpointerleave={cancelPress}
      oncontextmenu={(e) => e.preventDefault()}
    >
      {#each { length: size * size }, i (i)}
        <circle cx={(i % size) + 0.5} cy={Math.floor(i / size) + 0.5} r="0.06" class="dot" />
      {/each}
      {#if hintPath && !solved && !lost}
        <path class="hint-path" d={hintPath} />
      {/if}
      {#if previewInfo}
        <path class={['preview-path', { clear: !previewInfo.inWay.length }]} d={previewInfo.path} />
      {/if}
      {#each drawn as { a, line, head } (a.id)}
        <g
          class={[
            'arrow',
            {
              hit: hit === a.id,
              hinted: hinted === a.id,
              held: previewInfo?.id === a.id,
              'first-block': previewInfo?.inWay[0] === a.id,
              blocking: !!previewInfo?.inWay.includes(a.id),
            },
          ]}
          style:--color={COLORS[a.id % COLORS.length]}
        >
          <polyline points={line} />
          <polygon points={head} />
        </g>
      {/each}
    </svg>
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
  .hearts {
    color: #e0475b;
    letter-spacing: 0.1em;
  }
  .hearts .gone {
    color: #ccc;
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
    /* Takes the board's full size; on short screens the page scrolls instead of cropping it, and big boards scroll sideways. */
    flex: 1 0 auto;
    overflow-x: auto;
    padding: 0 0.3rem 0.6rem 0;
  }
  .board {
    /* Squares never get smaller than --min-cell; past that the board scrolls. */
    --min-cell: 14px;
    display: block;
    margin: 0 auto;
    width: max(min(100%, 34rem, max(16rem, calc(100dvh - 13rem))), calc(var(--n) * var(--min-cell)));
    aspect-ratio: 1;
    border: 3px solid var(--ink);
    border-radius: 1rem;
    background: #fffaf0;
    box-shadow: 4px 4px 0 var(--ink);
    touch-action: manipulation;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    cursor: pointer;
    /* Arrows fly off past the edge; hide them once they leave. */
    overflow: hidden;
  }
  @media (pointer: coarse) {
    .board {
      --min-cell: 20px;
    }
  }
  .board.previewing .arrow {
    opacity: 0.3;
  }
  .board.previewing .arrow.held,
  .board.previewing .arrow.blocking {
    opacity: 1;
  }
  .arrow.first-block {
    --color: #d8443c !important;
  }
  .preview-path {
    fill: none;
    stroke: #d8443c;
    stroke-width: 0.1;
    stroke-dasharray: 0.15 0.12;
    stroke-linecap: round;
  }
  .preview-path.clear {
    stroke: #3c9a4a;
  }
  .board.loading {
    opacity: 0.4;
    pointer-events: none;
  }
  .pickers {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
  }
  .board.done {
    cursor: default;
  }
  .dot {
    fill: rgb(43 43 43 / 0.15);
  }
  .arrow polyline {
    fill: none;
    stroke: var(--color);
    stroke-width: 0.26;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .arrow polygon {
    fill: var(--color);
    stroke: var(--color);
    stroke-width: 0.06;
    stroke-linejoin: round;
  }
  .arrow.hit {
    --color: #d8443c !important;
  }
  .hint-path {
    fill: none;
    stroke: var(--ink);
    stroke-width: 0.08;
    stroke-dasharray: 0.15 0.15;
    stroke-linecap: round;
    opacity: 0.6;
  }
  .arrow.hinted {
    animation: pulse 0.8s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }
</style>
