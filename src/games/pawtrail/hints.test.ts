import { describe, expect, it } from 'vitest';
import { pawHint } from './hints';
import { DIFFICULTIES, LEVELS, generate, type Difficulty, type Level } from './logic';

/** Plays a whole puzzle by hints alone, checking every hint is right. */
function playByHints(level: Level, difficulty: Difficulty) {
  const p = generate(level, difficulty);
  const n = p.size * p.size;
  const right = new Map(p.trail.slice(0, -1).map((x, k) => [x, p.trail[k + 1]]));
  const next = new Array(n).fill(-1);
  const banned = new Set<string>();
  const kinds: string[] = [];
  for (let step = 0; step < 4 * n && next.filter((j) => j >= 0).length < n - 1; step++) {
    const h = pawHint(p, next, banned);
    kinds.push(h.kind);
    expect(h.text).not.toMatch(/undefined|NaN/);
    const [a, b] = h.link;
    if (h.kind === 'place' || h.kind === 'reveal') {
      expect(right.get(a)).toBe(b);
      next[a] = b;
    } else if (h.kind === 'ruleout') {
      expect(right.get(a)).not.toBe(b);
      banned.add(`${a}>${b}`);
    } else throw new Error(`unexpected ${h.kind}: ${h.text}`);
  }
  p.trail.slice(0, -1).forEach((x, k) => expect(next[x]).toBe(p.trail[k + 1]));
  return kinds;
}

describe('paw trail hints', () => {
  for (const level of Object.keys(LEVELS) as Level[])
    for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[]) {
      if (level === 'small' && difficulty === 'hard') continue;
      it(`solve ${difficulty} ${level} puzzles with reasons, never revealing`, () => {
        for (let t = 0; t < 2; t++) expect(playByHints(level, difficulty)).not.toContain('reveal');
      }, 60000);
    }

  it('points out a wrong link', () => {
    const p = generate('small', 'easy');
    const next = new Array(16).fill(-1);
    const right = new Map(p.trail.slice(0, -1).map((x, k) => [x, p.trail[k + 1]]));
    // Link the cat somewhere its arrow points that isn't next on the trail, if it can.
    const start = p.trail[0];
    const wrongTo = [...Array(16).keys()].find((j) => j !== right.get(start) && j !== start && p.given[j] !== 1);
    next[start] = wrongTo!;
    const h = pawHint(p, next, new Set());
    expect(h.kind).toBe('wrong');
    expect(h.link[0]).toBe(start);
  });
});
