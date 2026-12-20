<script lang="ts">
  import idleUrl from '../assets/cat/cat-idle.svg';
  import walkUrl from '../assets/cat/cat-walk.svg';
  import sleepUrl from '../assets/cat/cat-sleep.svg';
  import type { Activity } from './cat';

  let { activity, facing, scale = 0.35 }: { activity: Activity; facing: 1 | -1; scale?: number } = $props();

  // Each drawing uses its own canvas: (cx, ground) is the point between the
  // paws on the floor, in that SVG's own units, so all three line up.
  const SPRITES: Record<Activity, { url: string; w: number; h: number; cx: number; ground: number }> = {
    idle: { url: idleUrl, w: 400, h: 400, cx: 200, ground: 344 },
    walk: { url: walkUrl, w: 400, h: 300, cx: 235, ground: 258 },
    sleep: { url: sleepUrl, w: 400, h: 300, cx: 210, ground: 252 },
  };
  // Only the walk is mirrored: the idle cat faces the viewer, and mirroring
  // the sleeping cat would turn its "Z"s backwards.
  const flip = $derived(activity === 'walk' && facing === -1);
</script>

<div class={["sprite", { flip }]}>
  <!-- All three stay loaded so switching activity never flashes. -->
  {#each Object.entries(SPRITES) as [name, s] (name)}
    <img
      src={s.url}
      alt=""
      draggable="false"
      class={{ shown: name === activity }}
      style:width="{s.w * scale}px"
      style:height="{s.h * scale}px"
      style:left="{-s.cx * scale}px"
      style:top="{-s.ground * scale}px"
    />
  {/each}
</div>

<style>
  .sprite {
    position: relative;
    width: 0;
    height: 0;
  }
  .flip {
    transform: scaleX(-1);
  }
  img {
    position: absolute;
    visibility: hidden;
    pointer-events: none;
    user-select: none;
  }
  img.shown {
    visibility: visible;
  }
</style>
