<script lang="ts">
  import CatSprite from '../../lib/CatSprite.svelte';
  import { DEFAULT_LOOK } from '../../lib/look';
  import { ROUND_LENGTH, newRound } from './logic';

  let {
    highScore,
    onFinish,
  }: {
    highScore: number | undefined;
    /** Called at the end of each round with the number of right answers. */
    onFinish: (score: number) => void;
  } = $props();

  // Questions from the last round, so the next one asks different ones.
  let recent = new Set<string>();

  let round = $state(newRound());
  let index = $state(0);
  let picked = $state<string | null>(null);
  let score = $state(0);
  let finished = $state(false);
  let wasBest = $state(false);
  let scroller = $state<HTMLElement>();

  const current = $derived(round[index]);
  const isLast = $derived(index === round.length - 1);

  function pick(option: string) {
    if (picked !== null || finished) return;
    picked = option;
    if (option === current.question.answer) score++;
  }

  function next() {
    if (picked === null) return;
    scroller?.scrollTo({ top: 0 });
    if (!isLast) {
      index++;
      picked = null;
      return;
    }
    finished = true;
    wasBest = highScore === undefined || score > highScore;
    onFinish(score);
  }

  function playAgain() {
    recent = new Set(round.map((r) => r.question.question));
    round = newRound(Math.random, ROUND_LENGTH, recent);
    index = 0;
    picked = null;
    score = 0;
    finished = false;
  }

  function onKey(e: KeyboardEvent) {
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, dialog')) return;
    if (finished) return;
    const n = Number(e.key);
    if (n >= 1 && n <= current.options.length) pick(current.options[n - 1]);
    else if (e.key === 'Enter' && picked !== null) {
      e.preventDefault();
      next();
    }
  }

  /** Brings the explanation and Next button into view on short screens. */
  function reveal(node: HTMLElement) {
    node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function verdict(s: number): string {
    if (s === ROUND_LENGTH) return 'Purr-fect! You know your cats.';
    if (s >= 8) return 'Impressive! The cats approve.';
    if (s >= 5) return 'Not bad at all!';
    return 'The cats are giving you a slow blink anyway.';
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="trivia" bind:this={scroller}>
  <div class="card">
    <div class="cat" aria-hidden="true">
      <CatSprite activity={finished && score < 5 ? 'sleep' : 'idle'} facing={1} look={DEFAULT_LOOK} scale={0.3} />
    </div>

    {#if !finished}
      <div class="top">
        <span>Question {index + 1} of {round.length}</span>
        <span class="score">Score: {score}</span>
      </div>
      <div class="progress" aria-hidden="true">
        <div style:width="{((index + (picked ? 1 : 0)) / round.length) * 100}%"></div>
      </div>

      <h2>{current.question.question}</h2>

      <div class="options">
        {#each current.options as option, i (option)}
          <button
            class={[
              'option',
              picked !== null && option === current.question.answer && 'right',
              picked === option && option !== current.question.answer && 'wrong',
            ]}
            disabled={picked !== null}
            onclick={() => pick(option)}
          >
            <span class="key">{i + 1}</span>
            {option}
          </button>
        {/each}
      </div>

      {#if picked !== null}
        <div class="feedback" aria-live="polite" {@attach reveal}>
          <p>
            <b>{picked === current.question.answer ? 'Correct!' : `Not quite! The answer is “${current.question.answer}”.`}</b>
            {current.question.fact}
          </p>
          <button class="primary" onclick={next}>{isLast ? 'See my score' : 'Next question'} →</button>
        </div>
      {/if}
    {:else}
      <div class="done">
        <h2>{score} out of {round.length}</h2>
        <p>{verdict(score)}</p>
        <p class="best">
          {#if wasBest}★ New high score!{:else if highScore !== undefined}★ Your best: {highScore} out of {ROUND_LENGTH}{/if}
        </p>
        <button class="primary" onclick={playAgain}>Play again</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .trivia {
    height: 100%;
    overflow: auto;
    padding: 1rem;
    box-sizing: border-box;
  }
  .card {
    position: relative;
    max-width: 40rem;
    /* Room above for the cat sitting on the card. */
    margin: 6.5rem auto 2rem;
    padding: 1.25rem 1.5rem 1.5rem;
    border: 3px solid var(--ink);
    border-radius: 18px;
    background: #fff;
    box-shadow: 4px 4px 0 var(--ink);
  }
  @media (max-width: 600px) {
    .trivia {
      padding: 0.5rem;
    }
    .card {
      margin-top: 5.5rem;
      padding: 1rem;
    }
  }
  .cat {
    /* Sits on the top edge of the card, paws on the border. */
    position: absolute;
    right: 3rem;
    top: 3px;
  }
  .top {
    display: flex;
    justify-content: space-between;
    font-size: 0.9rem;
    opacity: 0.75;
    padding-right: 5rem;
  }
  .score {
    font-weight: bold;
  }
  .progress {
    height: 8px;
    margin: 0.5rem 0 1rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    overflow: hidden;
  }
  .progress div {
    height: 100%;
    background: var(--accent);
    transition: width 0.3s;
  }
  h2 {
    margin: 0 0 1rem;
    font-size: 1.35rem;
    line-height: 1.3;
  }
  .options {
    display: grid;
    gap: 0.6rem;
  }
  .option {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    text-align: left;
    border-radius: 14px;
    padding: 0.6rem 0.9rem;
    font-size: 1rem;
  }
  .option:disabled {
    opacity: 1;
    cursor: default;
  }
  .option:not(:disabled):hover {
    background: #fff3e0;
  }
  .key {
    flex: none;
    display: grid;
    place-items: center;
    width: 1.6rem;
    height: 1.6rem;
    border: 2px solid var(--ink);
    border-radius: 50%;
    font-size: 0.85rem;
    font-weight: bold;
  }
  .option.right {
    background: #c8f0c8;
  }
  .option.wrong {
    background: #ffc9d0;
  }
  .feedback {
    margin-top: 1rem;
    padding: 0.8rem 1rem;
    border-radius: 12px;
    background: #fff8ea;
    border: 2px dashed rgb(43 43 43 / 0.3);
  }
  .feedback p {
    margin: 0 0 0.75rem;
  }
  .done {
    text-align: center;
    padding: 1rem 0 0.5rem;
  }
  .done h2 {
    font-size: 2rem;
    margin-bottom: 0.25rem;
  }
  .best {
    color: #c78a1c;
    font-weight: bold;
    min-height: 1.2em;
  }
</style>
