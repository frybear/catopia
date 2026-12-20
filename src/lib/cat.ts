import { randomLook } from './look';
import type { CatData } from './save';

export type Activity = 'idle' | 'walk' | 'sleep';

/** A cat in the room: its saved data plus what it is doing right now (not saved). */
export interface LiveCat {
  data: CatData;
  activity: Activity;
  /** Seconds left in the current idle or sleep. */
  timeLeft: number;
  targetX: number;
  targetY: number;
  /** 1 = facing right, -1 = facing left. */
  facing: 1 | -1;
}

export type Rng = () => number;

export const WALK_SPEED = 70; // px per second
const MARGIN_X = 0.06;
const MIN_Y = 0.2; // keep paws below the top of the room so the head stays visible
const MAX_Y = 0.97;

const between = (rng: Rng, min: number, max: number) => min + rng() * (max - min);
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const CAT_NAMES = [
  'Mochi', 'Biscuit', 'Pudding', 'Tofu', 'Noodle', 'Pickles', 'Maple', 'Sesame',
  'Dumpling', 'Clover', 'Pepper', 'Waffles', 'Bean', 'Nori', 'Toast', 'Marshmallow',
];

export function randomName(rng: Rng = Math.random): string {
  return CAT_NAMES[Math.floor(rng() * CAT_NAMES.length)];
}

export function newCat(rng: Rng = Math.random): CatData {
  return {
    id: crypto.randomUUID(),
    name: randomName(rng),
    x: between(rng, MARGIN_X, 1 - MARGIN_X),
    y: between(rng, MIN_Y + 0.1, MAX_Y),
    adoptedAt: Date.now(),
    look: randomLook(rng),
  };
}

export function wake(data: CatData, rng: Rng = Math.random): LiveCat {
  return { data, activity: 'idle', timeLeft: between(rng, 1, 3), targetX: data.x, targetY: data.y, facing: 1 };
}

/** Picks what the cat does after finishing an idle. */
function afterIdle(cat: LiveCat, rng: Rng, width: number, height: number): void {
  const roll = rng();
  if (roll < 0.6) startWalk(cat, rng, width, height);
  else if (roll < 0.8) {
    cat.activity = 'sleep';
    cat.timeLeft = between(rng, 6, 14);
  } else {
    cat.timeLeft = between(rng, 2, 4); // keep idling
  }
}

function startWalk(cat: LiveCat, rng: Rng, width: number, height: number): void {
  const angle = rng() * Math.PI * 2;
  const dist = between(rng, 80, 260);
  // Walking mostly sideways looks better than walking up and down the screen.
  cat.targetX = clamp(cat.data.x + (Math.cos(angle) * dist) / width, MARGIN_X, 1 - MARGIN_X);
  cat.targetY = clamp(cat.data.y + (Math.sin(angle) * dist * 0.4) / height, MIN_Y, MAX_Y);
  cat.activity = 'walk';
  if (cat.targetX !== cat.data.x) cat.facing = cat.targetX > cat.data.x ? 1 : -1;
}

/** Advances a cat by dt seconds in a room of width x height pixels. */
export function step(cat: LiveCat, dt: number, width: number, height: number, rng: Rng = Math.random): void {
  if (width <= 0 || height <= 0) return;
  if (cat.activity === 'walk') {
    const dx = (cat.targetX - cat.data.x) * width;
    const dy = (cat.targetY - cat.data.y) * height;
    const dist = Math.hypot(dx, dy);
    const move = WALK_SPEED * dt;
    if (dist <= move) {
      cat.data.x = cat.targetX;
      cat.data.y = cat.targetY;
      cat.activity = 'idle';
      cat.timeLeft = between(rng, 2, 5);
    } else {
      cat.data.x += (dx / dist) * (move / width);
      cat.data.y += (dy / dist) * (move / height);
    }
    return;
  }
  cat.timeLeft -= dt;
  if (cat.timeLeft > 0) return;
  if (cat.activity === 'sleep') {
    cat.activity = 'idle';
    cat.timeLeft = between(rng, 2, 4);
  } else {
    afterIdle(cat, rng, width, height);
  }
}

/** A click or tap: a sleeping cat wakes up, a walking one stops to look at you. */
export function poke(cat: LiveCat, rng: Rng = Math.random): void {
  cat.activity = 'idle';
  cat.timeLeft = between(rng, 2, 4);
}
