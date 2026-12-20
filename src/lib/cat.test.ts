import { describe, expect, it } from 'vitest';
import { newCat, poke, step, wake, type Activity } from './cat';

/** Deterministic random numbers for repeatable tests. */
function seeded(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

describe('cat behavior', () => {
  it('cycles through idle, walk and sleep and stays inside the room', () => {
    const rng = seeded(7);
    const cat = wake(newCat(rng), rng);
    const seen = new Set<Activity>();
    for (let i = 0; i < 20000; i++) {
      step(cat, 1 / 30, 800, 600, rng);
      seen.add(cat.activity);
      expect(cat.data.x).toBeGreaterThanOrEqual(0);
      expect(cat.data.x).toBeLessThanOrEqual(1);
      expect(cat.data.y).toBeGreaterThanOrEqual(0);
      expect(cat.data.y).toBeLessThanOrEqual(1);
    }
    expect(seen).toEqual(new Set(['idle', 'walk', 'sleep']));
  });

  it('faces the way it walks', () => {
    const rng = seeded(3);
    const cat = wake(newCat(rng), rng);
    for (let i = 0; i < 5000; i++) {
      const before = cat.data.x;
      step(cat, 1 / 30, 800, 600, rng);
      if (cat.activity === 'walk' && cat.data.x !== before) {
        expect(Math.sign(cat.data.x - before)).toBe(cat.facing);
      }
    }
  });

  it('wakes up when poked', () => {
    const cat = wake(newCat());
    cat.activity = 'sleep';
    cat.timeLeft = 100;
    poke(cat);
    expect(cat.activity).toBe('idle');
  });

  it('does nothing before the room has a size', () => {
    const cat = wake(newCat());
    const before = { ...cat.data };
    step(cat, 1, 0, 0);
    expect(cat.data).toEqual(before);
  });
});
