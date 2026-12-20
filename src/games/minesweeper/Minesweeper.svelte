<script lang="ts">
  import { onDestroy } from 'svelte';
  import { DIFFICULTIES, chord, createBoard, flagCount, reveal, toggleFlag, type Difficulty } from './logic';

  let {
    bestTimes,
    noGuess,
    onWin,
    onNoGuessChange,
  }: {
    bestTimes: Record<string, number>;
    /** Only deal boards that can be solved without guessing. */
    noGuess: boolean;
    /** Called once per win, with the time in seconds. */
    onWin: (difficulty: Difficulty, seconds: number) => void;
    onNoGuessChange: (on: boolean) => void;
  } = $props();

  let difficulty = $state<Difficulty>('easy');
  // svelte-ignore state_referenced_locally
  let board = $state(newBoard('easy', noGuess));
  let flagMode = $state(false);
  let startedAt = $state<number | null>(null);
  let endedAt = $state<number | null>(null);
  let now = $state(performance.now());
  let lastWin = $state<{ seconds: number; best: boolean } | null>(null);

  const ticker = setInterval(() => (now = performance.now()), 250);
  onDestroy(() => clearInterval(ticker));

  function newBoard(d: Difficulty, guessFree: boolean) {
    const { rows, cols, mines } = DIFFICULTIES[d];
    return createBoard(rows, cols, mines, guessFree);
  }

  function newGame(d: Difficulty = difficulty) {
    difficulty = d;
    board = newBoard(d, noGuess);
    startedAt = null;
    endedAt = null;
    lastWin = null;
  }

  const seconds = $derived(
    startedAt === null ? 0 : Math.max(0, Math.floor(((endedAt ?? now) - startedAt) / 1000)),
  );
  const minesLeft = $derived(board.mines - flagCount(board));
  const best = $derived(bestTimes[`minesweeper:${difficulty}`]);

  /** Starts and stops the clock, and reports a win, after each move. */
  function afterMove() {
    if (board.status === 'playing' && startedAt === null) startedAt = now = performance.now();
    if ((board.status === 'won' || board.status === 'lost') && endedAt === null) {
      endedAt = performance.now();
      if (board.status === 'won') {
        const time = Math.round(((endedAt - (startedAt ?? endedAt)) / 1000) * 10) / 10;
        lastWin = { seconds: time, best: best === undefined || time < best };
        onWin(difficulty, time);
      }
    }
  }

  // Touch: a long press flags. Mouse: right-click flags.
  let pressTimer: ReturnType<typeof setTimeout> | undefined;
  let longPressed = false;
  let pointerType = 'mouse';

  function onPointerDown(e: PointerEvent, i: number) {
    pointerType = e.pointerType;
    longPressed = false;
    clearTimeout(pressTimer);
    if (e.pointerType === 'mouse') return;
    pressTimer = setTimeout(() => {
      longPressed = true;
      toggleFlag(board, i);
      navigator.vibrate?.(15);
    }, 380);
  }

  function cancelPress() {
    clearTimeout(pressTimer);
  }

  function onClick(i: number) {
    if (longPressed) {
      longPressed = false;
      return;
    }
    const cell = board.cells[i];
    if (cell.state === 'revealed') chord(board, i);
    else if (flagMode) toggleFlag(board, i);
    else reveal(board, i);
    afterMove();
  }

  function onContextMenu(e: MouseEvent, i: number) {
    e.preventDefault();
    if (pointerType === 'mouse') toggleFlag(board, i);
  }

  const over = $derived(board.status === 'won' || board.status === 'lost');
</script>

<div class="game">
  <div class="bar">
    <div class="levels" role="group" aria-label="Difficulty">
      {#each Object.entries(DIFFICULTIES) as [id, d] (id)}
        <button class={{ on: id === difficulty }} onclick={() => newGame(id as Difficulty)}>{d.label}</button>
      {/each}
    </div>
    <div class="stats">
      <span title="Balls of yarn left to find">🧶 {minesLeft}</span>
      <span title="Time">⏱ {seconds}s</span>
      {#if best !== undefined}<span class="best" title="Your best time">★ {best}s</span>{/if}
    </div>
    <div class="tools">
      <button class={{ on: flagMode }} aria-pressed={flagMode} onclick={() => (flagMode = !flagMode)}>
        🐾 Flag mode
      </button>
      <button onclick={() => newGame()}>New game</button>
    </div>
  </div>

  <div class="options">
    <label title="Every board can be finished by logic alone, with no 50/50 guesses">
      <input
        type="checkbox"
        checked={noGuess}
        onchange={(e) => {
          onNoGuessChange(e.currentTarget.checked);
          // A board already being played keeps its yarn; the next one follows the setting.
          if (board.status === 'ready') board.noGuess = e.currentTarget.checked;
        }}
      />
      No-guess boards
    </label>
  </div>

  <p class="hint">
    {#if board.status === 'won'}
      <b>You found all the yarn!</b> {lastWin?.seconds}s{lastWin?.best ? ', a new best!' : '.'}
    {:else if board.status === 'lost'}
      <b>Tangled in yarn!</b> Press New game to try again.
    {:else}
      Find the hidden balls of yarn. Numbers say how many are next to a square.
      Right-click or long-press to mark one with a paw.
    {/if}
  </p>

  <div class="scroll">
    <div
      class={['board', board.status]}
      style:--cols={board.cols}
      role="grid"
      aria-label="Minesweeper board"
    >
      {#each board.cells as cell, i (i)}
        <button
          class={[
            'cell',
            cell.state,
            { boom: board.exploded === i, wrong: board.status === 'lost' && cell.state === 'flagged' && !cell.mine },
          ]}
          data-n={cell.state === 'revealed' && !cell.mine ? cell.adjacent : undefined}
          disabled={over}
          aria-label={cell.state === 'flagged'
            ? 'flagged'
            : cell.state === 'revealed'
              ? cell.mine
                ? 'yarn'
                : String(cell.adjacent || 'empty')
              : 'hidden'}
          onpointerdown={(e) => onPointerDown(e, i)}
          onpointerup={cancelPress}
          onpointerleave={cancelPress}
          onpointercancel={cancelPress}
          onclick={() => onClick(i)}
          oncontextmenu={(e) => onContextMenu(e, i)}
        >
          {#if cell.state === 'flagged'}
            <svg viewBox="0 0 24 24" aria-hidden="true" class="paw">
              <ellipse cx="12" cy="15.5" rx="5" ry="4.2" />
              <circle cx="6" cy="10" r="2.2" /><circle cx="10" cy="6.5" r="2.3" />
              <circle cx="14.5" cy="6.5" r="2.3" /><circle cx="18.5" cy="10" r="2.2" />
            </svg>
          {:else if cell.state === 'revealed' && cell.mine}
            <svg viewBox="0 0 24 24" aria-hidden="true" class="yarn">
              <circle cx="12" cy="12" r="8" />
              <path d="M6 8c4 1 9 5 11 10M5 13c4 0 8 2 10 7M9 4.8c3 2 7 6 10 7.5M14 4.5c-3 3-5 9-4 15" fill="none" />
              <path d="M18 18c2 1 3 2 4 4" fill="none" />
            </svg>
          {:else if cell.state === 'revealed' && cell.adjacent > 0}
            {cell.adjacent}
          {/if}
        </button>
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
  .levels,
  .tools,
  .stats {
    display: flex;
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
  .options {
    font-size: 0.85rem;
  }
  .options label {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    cursor: pointer;
  }
  .options input {
    width: 1.05rem;
    height: 1.05rem;
    accent-color: #e0607a;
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
    /* Squares shrink to fit narrow screens, down to a size you can still tap. */
    /* Width left for squares: screen, minus page padding, board padding and
       border (22px), minus the 3px gaps between squares. */
    --cell: clamp(26px, calc((100vw - 2.5rem - 22px - (var(--cols) - 1) * 3px) / var(--cols)), 38px);
    display: grid;
    grid-template-columns: repeat(var(--cols), var(--cell));
    grid-auto-rows: var(--cell);
    gap: 3px;
    margin: auto;
    padding: 8px;
    border: 3px solid var(--ink);
    border-radius: 14px;
    background: #f3e3c8;
    box-shadow: 3px 3px 0 var(--ink);
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    touch-action: manipulation;
  }
  .cell {
    all: unset;
    box-sizing: border-box;
    display: grid;
    place-items: center;
    border: 2px solid var(--ink);
    border-radius: 7px;
    background: #ffd9a8;
    box-shadow: inset -2px -3px 0 rgb(0 0 0 / 0.12);
    font-weight: bold;
    font-size: calc(var(--cell) * 0.55);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .cell.hidden:hover,
  .cell.flagged:hover {
    background: #ffe6c4;
  }
  .cell.revealed {
    background: #fffaf0;
    border-color: rgb(43 43 43 / 0.25);
    box-shadow: none;
    cursor: default;
  }
  .cell:disabled {
    cursor: default;
  }
  .cell.boom {
    background: #ff9aa9;
    border-color: var(--ink);
  }
  .cell.wrong {
    background: #d9d9d9;
    opacity: 0.6;
  }
  .cell:focus-visible {
    outline: 3px solid #7a8cc2;
    outline-offset: 1px;
  }
  .cell[data-n='1'] { color: #3b6fd4; }
  .cell[data-n='2'] { color: #2e9a4b; }
  .cell[data-n='3'] { color: #d8443c; }
  .cell[data-n='4'] { color: #7a3fb8; }
  .cell[data-n='5'] { color: #a8522a; }
  .cell[data-n='6'] { color: #1f9a9a; }
  .cell[data-n='7'] { color: #2b2b2b; }
  .cell[data-n='8'] { color: #777; }
  svg {
    width: 72%;
    height: 72%;
  }
  .paw {
    fill: #e0607a;
  }
  .yarn {
    fill: #ff8fa3;
    stroke: #b8455c;
    stroke-width: 1.4;
    stroke-linecap: round;
  }
</style>
