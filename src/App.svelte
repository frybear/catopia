<script lang="ts">
  import { onMount } from 'svelte';
  import CatSprite from './lib/CatSprite.svelte';
  import SaveDialog from './lib/SaveDialog.svelte';
  import Minesweeper from './games/minesweeper/Minesweeper.svelte';
  import type { Difficulty } from './games/minesweeper/logic';
  import Trivia from './games/trivia/Trivia.svelte';
  import WordPounce from './games/wordpounce/WordPounce.svelte';
  import Zoomies from './games/zoomies/Zoomies.svelte';
  import Pointers from './games/pointers/Pointers.svelte';
  import PawTrail from './games/pawtrail/PawTrail.svelte';
  import StarBattle from './games/starbattle/StarBattle.svelte';
  import Sudoku from './games/sudoku/Sudoku.svelte';
  import { newCat, poke, step, wake, type LiveCat } from './lib/cat';
  import { describeLook } from './lib/look';
  import { SAVE_VERSION, loadSave, writeSave, type SaveData } from './lib/save';

  const initialSave = loadSave();
  let cats = $state<LiveCat[]>(initialSave.cats.map((c) => wake(c)));
  let bestTimes = $state<Record<string, number>>(initialSave.bestTimes);
  let settings = $state<Record<string, boolean>>(initialSave.settings);
  let highScores = $state<Record<string, number>>(initialSave.highScores);
  let screen = $state<'room' | 'minesweeper' | 'trivia' | 'starbattle' | 'sudoku' | 'wordpounce' | 'zoomies' | 'pointers' | 'pawtrail'>('room');
  const SCREEN_NAMES = { room: 'test room', minesweeper: 'minesweeper', trivia: 'cat trivia', starbattle: 'star battle', sudoku: 'sudoku', wordpounce: 'word pounce', zoomies: 'zoomies', pointers: 'pointers', pawtrail: 'paw trail' };
  let roomWidth = $state(0);
  let roomHeight = $state(0);
  let saveSnapshot = $state<SaveData | null>(null);

  function currentSave(): SaveData {
    return {
      version: SAVE_VERSION,
      updatedAt: Date.now(),
      cats: cats.map((c) => $state.snapshot(c.data)),
      bestTimes: $state.snapshot(bestTimes),
      highScores: $state.snapshot(highScores),
      settings: $state.snapshot(settings),
    };
  }

  function persist() {
    writeSave(currentSave());
  }

  function spawnCat() {
    cats.push(wake(newCat()));
    persist();
  }

  function clearCats() {
    if (cats.length && !confirm('Remove all cats from this room?')) return;
    cats = [];
    persist();
  }

  function importSave(data: SaveData) {
    cats = data.cats.map((c) => wake(c));
    bestTimes = data.bestTimes;
    highScores = data.highScores;
    settings = data.settings;
    persist();
  }

  function recordBestTime(key: string, seconds: number) {
    if (bestTimes[key] === undefined || seconds < bestTimes[key]) bestTimes[key] = seconds;
    persist();
  }

  function recordWin(difficulty: Difficulty, seconds: number) {
    recordBestTime(`minesweeper:${difficulty}`, seconds);
  }

  function recordHighScore(key: string, score: number) {
    if (highScores[key] === undefined || score > highScores[key]) highScores[key] = score;
  }

  function recordTriviaScore(score: number) {
    if (highScores.trivia === undefined || score > highScores.trivia) highScores.trivia = score;
    persist();
  }

  onMount(() => {
    let last = performance.now();
    let raf = requestAnimationFrame(function frame(now) {
      // Cap the step so a cat doesn't teleport after the tab was in the background.
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      for (const cat of cats) step(cat, dt, roomWidth, roomHeight);
      raf = requestAnimationFrame(frame);
    });
    // Positions change every frame, so save them now and then rather than constantly.
    const timer = setInterval(persist, 5000);
    const onHide = () => document.visibilityState === 'hidden' && persist();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', persist);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', persist);
    };
  });
</script>

<main>
  <header>
    <h1>Catopia <small>{SCREEN_NAMES[screen]}</small></h1>
    <div class="actions">
      {#if screen === 'room'}
        <button class="primary" onclick={spawnCat}>+ Spawn cat</button>
        <button onclick={clearCats}>Clear</button>
        <button onclick={() => (screen = 'minesweeper')}>🧶 Minesweeper</button>
        <button onclick={() => (screen = 'starbattle')}>⭐ Star Battle</button>
        <button onclick={() => (screen = 'sudoku')}>🔢 Sudoku</button>
        <button onclick={() => (screen = 'wordpounce')}>🔤 Word Pounce</button>
        <button onclick={() => (screen = 'zoomies')}>➶ Zoomies</button>
        <button onclick={() => (screen = 'pointers')}>➚ Pointers</button>
        <button onclick={() => (screen = 'pawtrail')}>🐾 Paw Trail</button>
        <button onclick={() => (screen = 'trivia')}>❓ Cat trivia</button>
      {:else}
        <button class="primary" onclick={() => (screen = 'room')}>← Back to cats</button>
      {/if}
      <button onclick={() => (saveSnapshot = currentSave())}>Save &amp; sync</button>
    </div>
  </header>

  {#if screen === 'minesweeper'}
    <div class="screen"><Minesweeper
        {bestTimes}
        noGuess={settings['minesweeper.noGuess'] ?? true}
        onWin={recordWin}
        onNoGuessChange={(on) => {
          settings['minesweeper.noGuess'] = on;
          persist();
        }}
      /></div>
  {:else if screen === 'pawtrail'}
    <div class="screen"><PawTrail {bestTimes} onWin={recordBestTime} /></div>
  {:else if screen === 'pointers'}
    <div class="screen"><Pointers {bestTimes} onWin={recordBestTime} /></div>
  {:else if screen === 'zoomies'}
    <div class="screen"><Zoomies {bestTimes} onWin={recordBestTime} /></div>
  {:else if screen === 'wordpounce'}
    <div class="screen"><WordPounce {highScores} onScore={recordHighScore} /></div>
  {:else if screen === 'trivia'}
    <div class="screen"><Trivia highScore={highScores.trivia} onFinish={recordTriviaScore} /></div>
  {:else if screen === 'sudoku'}
    <div class="screen">
      <Sudoku {bestTimes} onWin={recordBestTime} />
    </div>
  {:else if screen === 'starbattle'}
    <div class="screen">
      <StarBattle {bestTimes} onWin={recordBestTime} />
    </div>
  {/if}

  <!-- Hidden rather than removed while a game is open: with no size, the cats just pause. -->
  <div class="room" hidden={screen !== 'room'} bind:clientWidth={roomWidth} bind:clientHeight={roomHeight}>
    {#if cats.length === 0}
      <p class="empty"><span>No cats yet. Press <b>Spawn cat</b>!</span></p>
    {/if}
    {#each cats as cat (cat.data.id)}
      <button
        class="cat"
        title="{cat.data.name}, {describeLook(cat.data.look)} ({cat.activity === 'sleep' ? 'sleeping' : cat.activity === 'walk' ? 'walking' : 'idle'})"
        aria-label={cat.data.name}
        style:left="{cat.data.x * roomWidth}px"
        style:top="{cat.data.y * roomHeight}px"
        style:z-index={Math.round(cat.data.y * 1000)}
        style:--size={cat.data.look.size}
        onclick={() => poke(cat)}
      >
        <CatSprite activity={cat.activity} facing={cat.facing} look={cat.data.look} />
      </button>
    {/each}
  </div>

  <footer hidden={screen !== 'room'}>{cats.length} {cats.length === 1 ? 'cat' : 'cats'} · click a cat to wake it or make it stop</footer>
</main>

{#if saveSnapshot}
  <SaveDialog save={saveSnapshot} onImport={importSave} onClose={() => (saveSnapshot = null)} />
{/if}

<style>
  main {
    display: flex;
    flex-direction: column;
    height: 100dvh;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.6rem 1rem;
    border-bottom: 3px solid var(--ink);
    background: #ffe8c7;
  }
  h1 {
    margin: 0;
    font-size: 1.5rem;
  }
  h1 small {
    font-size: 0.9rem;
    font-weight: normal;
    opacity: 0.6;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .actions button {
    white-space: nowrap;
  }
  @media (max-width: 600px) {
    .actions {
      gap: 0.35rem;
    }
    .actions button {
      padding: 0.35rem 0.7rem;
      font-size: 0.9rem;
    }
  }
  .room {
    position: relative;
    flex: 1;
    overflow: hidden;
    background:
      linear-gradient(to bottom, transparent 0 14%, rgb(43 43 43 / 0.08) 14% calc(14% + 3px), transparent 0),
      #fffaf0;
  }
  .screen {
    flex: 1;
    min-height: 0;
  }
  .room[hidden] {
    display: none;
  }
  .empty {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    margin: 0;
    opacity: 0.6;
  }
  /* The button is a 0x0 anchor at the cat's paws; the drawing hangs off it. */
  .cat {
    position: absolute;
    width: 0;
    height: 0;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
    translate: none;
    cursor: pointer;
  }
  .cat::after {
    /* Clickable area around the body. */
    content: '';
    position: absolute;
    left: calc(-55px * var(--size, 1));
    top: calc(-110px * var(--size, 1));
    width: calc(110px * var(--size, 1));
    height: calc(115px * var(--size, 1));
  }
  footer {
    padding: 0.35rem 1rem;
    font-size: 0.8rem;
    opacity: 0.7;
    border-top: 2px dashed rgb(43 43 43 / 0.2);
  }
</style>
