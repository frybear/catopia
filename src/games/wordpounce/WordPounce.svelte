<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    Dictionary,
    SIZES,
    findPath,
    generateBoard,
    scoreWord,
    touching,
    wordOf,
    type Board,
    type Size,
  } from './logic';

  let {
    highScores,
    onScore,
  }: {
    highScores: Record<string, number>;
    /** Called at the end of each round with its high-score key and score. */
    onScore: (key: string, score: number) => void;
  } = $props();

  // ---- loading the word list (once per visit) --------------------------------

  let dict = $state<Dictionary | null>(null);
  let loadError = $state(false);
  loadDictionary().then(
    (d) => (dict = d),
    () => (loadError = true),
  );

  // ---- round state -----------------------------------------------------------

  let size = $state<Size>(4);
  let board = $state<Board>([]);
  let words = $state<Map<string, number[]>>(new Map());
  let found = $state<string[]>([]);
  let phase = $state<'ready' | 'playing' | 'over'>('ready');
  let endsAt = $state(0);
  let endedAt = $state(0);
  let now = $state(performance.now());
  /** The tiles picked so far, in order. */
  let path = $state<number[]>([]);
  /** Letters typed on a keyboard (the path follows them). */
  let typed = $state('');
  let message = $state<{ text: string; good: boolean } | null>(null);
  /** A missed word to show on the board after the round. */
  let shown = $state<string | null>(null);
  let lastResult = $state<{ score: number; best: boolean } | null>(null);

  const ticker = setInterval(() => {
    now = performance.now();
    if (phase === 'playing' && now >= endsAt) finish();
  }, 200);
  onDestroy(() => clearInterval(ticker));

  const score = $derived(found.reduce((s, w) => s + scoreWord(w.length), 0));
  const secondsLeft = $derived(
    phase === 'ready' ? SIZES[size].seconds : Math.max(0, Math.ceil(((phase === 'over' ? endedAt : now) - endsAt) / -1000)),
  );
  const clock = $derived(`${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`);
  const highKey = $derived(`wordpounce:${size}`);
  const high = $derived(highScores[highKey]);
  const current = $derived(typed || wordOf(board, path));
  /** Common words the player didn't find, longest first. */
  const missed = $derived(
    [...words.keys()]
      .filter((w) => !found.includes(w) && dict?.isCommon(w))
      .sort((a, b) => b.length - a.length || a.localeCompare(b)),
  );
  const shownPath = $derived(shown ? (words.get(shown) ?? []) : []);
  const litPath = $derived(phase === 'over' ? shownPath : path);

  function start(s: Size = size) {
    if (!dict) return;
    size = s;
    const made = generateBoard(s, dict);
    board = made.board;
    words = made.words;
    found = [];
    path = [];
    typed = '';
    message = null;
    shown = null;
    lastResult = null;
    phase = 'playing';
    now = performance.now();
    endsAt = now + SIZES[s].seconds * 1000;
  }

  function finish() {
    endedAt = Math.min(performance.now(), endsAt);
    phase = 'over';
    path = [];
    typed = '';
    message = null;
    lastResult = { score, best: score > 0 && (high === undefined || score > high) };
    if (score > 0) onScore(highKey, score);
  }

  function say(text: string, good = false) {
    message = { text, good };
  }

  function submit() {
    if (phase !== 'playing') return;
    const word = current;
    path = [];
    typed = '';
    if (!word) return;
    const { minLength } = SIZES[size];
    if (word.length < minLength) return say(`Words need at least ${minLength} letters.`);
    if (found.includes(word)) return say(`You already found ${word.toUpperCase()}.`);
    if (!words.has(word)) return say(`${word.toUpperCase()} isn't in the word list.`);
    found = [word, ...found];
    const pts = scoreWord(word.length);
    say(`${word.toUpperCase()} +${pts}`, true);
  }

  // ---- picking tiles with a pointer -----------------------------------------
  // Drag across tiles and let go to submit, or tap tiles one by one and tap
  // the last one again to submit.

  let dragging = false;
  let moved = false;
  let tappedLast = false;

  function tileAt(e: PointerEvent, strict: boolean): number | null {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-i]');
    if (!el) return null;
    if (strict) {
      // While dragging, only count the middle of a tile, so diagonals are easy.
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) > r.width * 0.42) return null;
    }
    return Number(el.dataset.i);
  }

  function onPointerDown(e: PointerEvent) {
    if (phase !== 'playing' || e.button !== 0) return;
    const i = tileAt(e, false);
    if (i === null) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    typed = '';
    dragging = true;
    moved = false;
    tappedLast = false;
    const last = path[path.length - 1];
    if (path.length && i === last) tappedLast = true;
    else if (path.length && touching(size, last, i) && !path.includes(i)) path = [...path, i];
    else path = [i];
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragging) return;
    const i = tileAt(e, true);
    if (i === null) return;
    const last = path[path.length - 1];
    if (i === last) return;
    if (i === path[path.length - 2]) {
      path = path.slice(0, -1); // backing up
      moved = true;
    } else if (touching(size, last, i) && !path.includes(i)) {
      path = [...path, i];
      moved = true;
    }
  }

  function onPointerUp() {
    if (!dragging) return;
    dragging = false;
    if (moved || tappedLast) submit();
  }

  // ---- typing ----------------------------------------------------------------

  function onKey(e: KeyboardEvent) {
    if (phase !== 'playing' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, dialog')) return;
    if (/^[a-z]$/i.test(e.key)) {
      e.preventDefault();
      typed += e.key.toLowerCase();
      path = findPath(board, typed) ?? [];
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      typed = typed.slice(0, -1);
      path = typed ? (findPath(board, typed) ?? []) : [];
    } else if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key === 'Escape') {
      typed = '';
      path = [];
    }
  }

  const typedFits = $derived(!typed || path.length > 0);

  /** Centers of the lit tiles, for the line joining them (board units: one tile = 1). */
  const linePoints = $derived(litPath.map((i) => `${(i % size) + 0.5},${Math.floor(i / size) + 0.5}`).join(' '));
</script>

<script lang="ts" module>
  import wordsUrl from './words.txt?url';

  const SIZE_LIST: Size[] = [4, 5];
  let loading: Promise<Dictionary> | null = null;

  /** Fetches and indexes the word list, once. */
  function loadDictionary(): Promise<Dictionary> {
    loading ??= fetch(wordsUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then((text) => Dictionary.parse(text))
      .catch((err) => {
        loading = null;
        throw err;
      });
    return loading;
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="game">
  <div class="bar">
    <div class="group" role="group" aria-label="Board size">
      {#each SIZE_LIST as s (s)}
        <button class={{ on: s === size }} disabled={phase === 'playing'} onclick={() => (size = s)}>{SIZES[s].label}</button>
      {/each}
    </div>
    <div class="stats">
      <span title="Time left" class={{ low: phase === 'playing' && secondsLeft <= 15 }}>⏱ {clock}</span>
      <span title="Score">🐾 {score}</span>
      {#if high !== undefined}<span class="best" title="Your high score">Best {high}</span>{/if}
    </div>
    <div class="group">
      {#if phase === 'playing'}
        <button onclick={finish}>End round</button>
      {:else}
        <button class="primary" disabled={!dict} onclick={() => start()}>{phase === 'over' ? 'New round' : 'Start'}</button>
      {/if}
    </div>
  </div>

  <p class="hint">
    {#if loadError}
      Couldn't load the word list. Check your connection and reopen the game.
    {:else if !dict}
      Loading words…
    {:else if phase === 'ready'}
      Find words by chaining touching letters: sideways, up, down or diagonally, without using a letter twice. Drag
      across the letters and let go, tap them one by one and tap the last again, or type. Words need at least
      {SIZES[size].minLength} letters. You have {SIZES[size].seconds / 60} minutes.
    {:else if phase === 'over'}
      <b>{secondsLeft ? 'Round over!' : "Time's up!"}</b> {score} points from {found.length} word{found.length === 1 ? '' : 's'}{lastResult?.best && score
        ? ', a new high score!'
        : '.'}
      The board had {words.size} words.
    {:else if message}
      <span class={{ good: message.good }}>{message.text}</span>
    {:else}
      Words need at least {SIZES[size].minLength} letters.
    {/if}
  </p>

  <div class="play">
    <div class="left">
      <div class={['word', { bad: !typedFits }]} aria-live="polite">{current.toUpperCase() || ' '}</div>
      <div
        class={['board', { waiting: phase === 'ready' }]}
        style:--size={size}
        role="grid"
        aria-label="Letter board"
        tabindex="-1"
        onpointerdown={onPointerDown}
        onpointermove={onPointerMove}
        onpointerup={onPointerUp}
        onpointercancel={onPointerUp}
      >
        {#if phase === 'ready'}
          {#each { length: size * size }, i (i)}<div class="tile blank" data-i={i}>🐾</div>{/each}
        {:else}
          {#each board as tile, i (i)}
            <div class={['tile', { lit: litPath.includes(i), head: litPath[litPath.length - 1] === i }]} data-i={i} role="gridcell">
              {tile === 'qu' ? 'Qu' : tile.toUpperCase()}
            </div>
          {/each}
          <svg class="line" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
            {#if litPath.length > 1}<polyline points={linePoints} />{/if}
          </svg>
        {/if}
      </div>
      {#if phase === 'playing'}
        <div class="controls">
          <button class="primary" onclick={submit} disabled={!current}>✓ Enter word</button>
          <button
            onclick={() => {
              path = [];
              typed = '';
            }}
            disabled={!current}>Clear</button
          >
        </div>
      {/if}
    </div>

    <div class="lists">
      <h3>Found ({found.length})</h3>
      {#if found.length}
        <ul class="found">
          {#each found as w (w)}<li>{w} <small>+{scoreWord(w.length)}</small></li>{/each}
        </ul>
      {:else}
        <p class="none">{phase === 'over' ? 'No words this time.' : 'Nothing yet.'}</p>
      {/if}
      {#if phase === 'over'}
        <h3>Missed common words ({missed.length})</h3>
        <p class="none">Tap one to see where it was.</p>
        <ul class="missed">
          {#each missed.slice(0, 60) as w (w)}
            <li><button class={{ on: shown === w }} onclick={() => (shown = shown === w ? null : w)}>{w}</button></li>
          {/each}
        </ul>
        {#if missed.length > 60}<p class="none">…and {missed.length - 60} more.</p>{/if}
      {/if}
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
    overflow: auto;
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
  .low {
    color: #d8443c;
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
    min-height: 1.3em;
  }
  .good {
    color: #2f8a3e;
    font-weight: bold;
  }
  .play {
    display: flex;
    flex-wrap: wrap;
    gap: 1.25rem;
    justify-content: center;
    align-items: flex-start;
  }
  .left {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
  }
  .word {
    font-size: 1.6rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    min-height: 2rem;
    white-space: pre;
  }
  .word.bad {
    color: #d8443c;
  }
  .board {
    --gap: 0.45rem;
    position: relative;
    display: grid;
    grid-template-columns: repeat(var(--size), 1fr);
    gap: var(--gap);
    width: min(92vw, 26rem);
    padding: var(--gap);
    box-sizing: border-box;
    border: 3px solid var(--ink);
    border-radius: 1rem;
    background: #ffe8c7;
    box-shadow: 4px 4px 0 var(--ink);
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    outline: none;
  }
  .tile {
    position: relative;
    z-index: 1;
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    border: 2px solid var(--ink);
    border-radius: 0.7rem;
    background: #fffaf0;
    box-shadow: 0 3px 0 var(--ink);
    font-size: calc(min(92vw, 26rem) / var(--size) * 0.42);
    font-weight: 800;
    cursor: pointer;
  }
  .tile.blank {
    font-size: calc(min(92vw, 26rem) / var(--size) * 0.3);
    opacity: 0.35;
  }
  .tile.lit {
    background: #ffe08a;
  }
  .tile.head {
    background: #ffc94d;
  }
  .line {
    position: absolute;
    /* Each tile plus one gap is one unit, so tile centres line up exactly. */
    inset: calc(var(--gap) / 2);
    width: calc(100% - var(--gap));
    height: calc(100% - var(--gap));
    z-index: 2;
    pointer-events: none;
  }
  .line polyline {
    fill: none;
    stroke: rgb(240 138 36 / 0.7);
    stroke-width: 0.12;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .controls {
    display: flex;
    gap: 0.5rem;
  }
  .lists {
    width: min(92vw, 18rem);
  }
  h3 {
    margin: 0.25rem 0;
    font-size: 1rem;
  }
  .none {
    margin: 0.25rem 0;
    font-size: 0.85rem;
    opacity: 0.7;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .found li {
    padding: 0.15rem 0.5rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: #fff;
    font-weight: 600;
  }
  .found small {
    opacity: 0.6;
  }
  .missed button {
    padding: 0.15rem 0.55rem;
    font-size: 0.9rem;
    box-shadow: none;
  }
</style>
