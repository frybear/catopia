import { describe, expect, it } from 'vitest';
import { pointersHint } from './hints';
import { DIFFICULTIES, LEVELS, generate, slotsFor, type Difficulty, type Level } from './logic';

/** Plays a whole puzzle by hints alone, checking every hint is right. */
function playByHints(level: Level, difficulty: Difficulty) {
  const p = generate(level, difficulty);
  const slots = slotsFor(p.size);
  const arrows = [...p.given];
  const known = slots.map((s) => (1 << s.options.length) - 1);
  const kinds: string[] = [];
  for (let step = 0; step < 300 && arrows.some((d) => d < 0); step++) {
    const h = pointersHint(p, arrows, known);
    kinds.push(h.kind);
    expect(h.text.length).toBeGreaterThan(20);
    if (h.kind === 'place' || h.kind === 'reveal') {
      expect(h.dir).toBe(p.solution[h.targets[0]]);
      arrows[h.targets[0]] = h.dir!;
    } else if (h.kind === 'ruleout') {
      for (const [k, d] of h.removals!) {
        expect(d).not.toBe(p.solution[k]);
        known[k] &= ~(1 << slots[k].options.indexOf(d));
      }
    } else throw new Error(`unexpected ${h.kind}: ${h.text}`);
  }
  expect(arrows).toEqual(p.solution);
  return kinds;
}

describe('pointers hints', () => {
  for (const level of Object.keys(LEVELS) as Level[])
    for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[]) {
      it(`solve ${difficulty} ${level} puzzles with reasons, never revealing`, () => {
        for (let t = 0; t < 3; t++) expect(playByHints(level, difficulty)).not.toContain('reveal');
      });
    }

  it('points out a wrong arrow and the number it overfills', () => {
    const p = generate('small', 'easy');
    const arrows = [...p.given];
    const slots = slotsFor(p.size);
    const k = arrows.findIndex((d, j) => d < 0 && slots[j].options.length > 1);
    arrows[k] = slots[k].options.find((d) => d !== p.solution[k])!;
    const h = pointersHint(p, arrows, slots.map((s) => (1 << s.options.length) - 1));
    expect(h.kind).toBe('wrong');
    expect(h.targets).toEqual([k]);
  });
});
