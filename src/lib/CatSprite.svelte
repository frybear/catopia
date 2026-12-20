<script lang="ts">
  import type { Activity } from './cat';
  import type { CatLook } from './look';
  import { spriteUrl } from './sprites';

  let {
    activity,
    facing,
    look,
    scale: baseScale = 0.35,
  }: { activity: Activity; facing: 1 | -1; look: CatLook; scale?: number } = $props();
  const scale = $derived(baseScale * look.size);

  // Each drawing uses its own canvas: (cx, ground) is the point between the
  // paws on the floor, in that SVG's own units, so all three line up.
  const SPRITES: Record<Activity, { w: number; h: number; cx: number; ground: number }> = {
    idle: { w: 400, h: 400, cx: 200, ground: 344 },
    walk: { w: 400, h: 300, cx: 235, ground: 258 },
    sleep: { w: 400, h: 300, cx: 210, ground: 252 },
  };
  // Only the walk is mirrored: the idle cat faces the viewer, and mirroring
  // the sleeping cat would turn its "Z"s backwards.
  const flip = $derived(activity === 'walk' && facing === -1);
</script>

<div class={["sprite", { flip }]}>
  <!-- All three stay loaded so switching activity never flashes. -->
  {#each Object.entries(SPRITES) as [name, s] (name)}
    <img
      src={spriteUrl(name as Activity, look)}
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
