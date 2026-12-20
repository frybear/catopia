import { describe, expect, it } from 'vitest';
import { starHint } from './hints';
import { DIFFICULTIES, LEVELS, generatePuzzle, isSolved, type Difficulty, type Level, type Mark } from './logic';

describe('star battle hints', () => {
  for (const level of Object.keys(LEVELS) as Level[]) {
    it(`walk ${level} puzzles to the end without wrong steps`, () => {
      for (const d of Object.keys(DIFFICULTIES) as Difficulty[]) {
        const p = generatePuzzle(level, d);
        const marks: Mark[] = new Array(p.size * p.size).fill('empty');
        const known = new Array(p.size * p.size).fill(false);
        let reveals = 0;
        for (let step = 0; step < 500 && !isSolved(p, marks); step++) {
          const h = starHint(p, marks, known);
          expect(h.kind).not.toBe('wrong');
          expect(h.targets.length).toBeGreaterThan(0);
          for (const i of h.targets) {
            if (h.kind === 'star' || h.kind === 'reveal') {
              expect(p.solution[i]).toBe(true);
              marks[i] = 'star';
            } else {
              expect(p.solution[i]).toBe(false);
              known[i] = true;
              marks[i] = 'dot';
            }
          }
          if (h.kind === 'reveal') reveals++;
        }
        expect(isSolved(p, marks)).toBe(true);
        expect(reveals).toBe(0);
      }
    }, 60000);
  }

  it('points out a wrong star first', () => {
    const p = generatePuzzle('small', 'easy');
    const marks: Mark[] = new Array(36).fill('empty');
    const i = p.solution.findIndex((s) => !s);
    marks[i] = 'star';
    const h = starHint(p, marks, new Array(36).fill(false));
    expect(h.kind).toBe('wrong');
    expect(h.targets).toEqual([i]);
  });
});
