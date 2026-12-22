import { describe, expect, it } from "vitest";
import { logicSolve } from "./grade";
import {
  DIFFICULTIES,
  LEVELS,
  along,
  countTrails,
  dirBetween,
  generate,
  gradePawTrail,
  type Difficulty,
  type Level,
} from "./logic";

describe("paw trail", () => {
  it("finds directions between squares on a line", () => {
    expect(dirBetween(4, 0, 3)).toBe(2); // right
    expect(dirBetween(4, 0, 15)).toBe(3); // down-right
    expect(dirBetween(4, 0, 6)).toBe(-1); // knight-ish: not on a line
    expect(along(4, 5, 0)).toEqual([1]);
  });

  for (const level of Object.keys(LEVELS) as Level[])
    for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[]) {
      if (level === "small" && difficulty === "hard") continue; // 4×4 is never hard
      it(`makes ${difficulty} ${level} puzzles with exactly one trail`, () => {
        for (let t = 0; t < 3; t++) {
          const p = generate(level, difficulty);
          expect(p.difficulty).toBe(difficulty);
          expect(gradePawTrail(p.size, p.arrows, p.given)).toBe(difficulty);
          const r = logicSolve(p.size, p.arrows, p.given);
          for (let k = 0; k + 1 < p.trail.length; k++)
            expect(r.links.next[p.trail[k]]).toBe(p.trail[k + 1]);
          if (difficulty !== "easy")
            expect(
              logicSolve(
                p.size,
                p.arrows,
                p.given,
                difficulty === "medium" ? 1 : 2,
              ).solved,
            ).toBe(false);
          const n = p.size * p.size;
          expect(new Set(p.trail).size).toBe(n);
          // Each step follows the arrow.
          for (let k = 0; k + 1 < n; k++)
            expect(along(p.size, p.trail[k], p.arrows[p.trail[k]])).toContain(
              p.trail[k + 1],
            );
          expect(p.arrows[p.trail[n - 1]]).toBe(-1);
          expect(p.given[p.trail[0]]).toBe(1);
          expect(p.given[p.trail[n - 1]]).toBe(n);
          p.given.forEach((k, i) => k && expect(p.trail[k - 1]).toBe(i));
          expect(countTrails(p.size, p.arrows, p.given, 3)).toBe(1);
        }
      }, 60000);
    }
});
