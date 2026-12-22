import { describe, expect, it } from "vitest";
import {
  DIFFICULTIES,
  LEVELS,
  counts,
  generate,
  gradePointers,
  logicSolve,
  slotsFor,
  solve,
  type Difficulty,
  type Level,
} from "./logic";

describe("pointers", () => {
  it("lists ring squares with only inward directions", () => {
    const slots = slotsFor(4);
    expect(slots).toHaveLength(16);
    // The top-left ring square (above column 0) can point down or down-right, not down-left.
    expect(slots[0].options.sort()).toEqual([3, 4]);
    expect(slots[0].hits[slots[0].options.indexOf(4)]).toEqual([0, 4, 8, 12]);
  });

  it("counts arrows pointing at each square", () => {
    const arrows = new Array(16).fill(-1);
    arrows[0] = 3; // diagonal from above column 0: (0,1), (1,2), (2,3)
    expect(counts(4, arrows)).toEqual([
      0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0,
    ]);
  });

  for (const level of Object.keys(LEVELS) as Level[])
    for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[]) {
      it(`makes ${difficulty} ${level} puzzles with exactly one answer`, () => {
        for (let t = 0; t < 4; t++) {
          const p = generate(level, difficulty);
          expect(p.difficulty).toBe(difficulty);
          expect(gradePointers(p.size, p.numbers, p.given)).toBe(difficulty);
          // Easier reasoning isn't enough.
          if (difficulty !== "easy")
            expect(
              logicSolve(
                p.size,
                p.numbers,
                p.given,
                difficulty === "medium" ? 1 : 2,
              ).solved,
            ).toBe(false);
          expect(counts(p.size, p.solution)).toEqual(p.numbers);
          const found = solve(p.size, p.numbers, p.given, 3);
          expect(found).toEqual([p.solution]);
          p.given.forEach((d, k) => d >= 0 && expect(d).toBe(p.solution[k]));
        }
      });
    }

  it("finds every answer when nothing is given", () => {
    // Brute force on 2x2: 8 ring squares.
    const slots = slotsFor(2);
    const target = counts(
      2,
      slots.map((s) => s.options[0]),
    );
    let brute = 0;
    const walk = (k: number, picked: number[]) => {
      if (k === slots.length) {
        if (counts(2, picked).every((x, i) => x === target[i])) brute++;
        return;
      }
      for (const d of slots[k].options) walk(k + 1, [...picked, d]);
    };
    walk(0, []);
    expect(solve(2, target, new Array(8).fill(-1), 1000)).toHaveLength(brute);
  });
});
