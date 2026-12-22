import { describe, expect, it } from "vitest";
import {
  DIFFICULTIES,
  LEVELS,
  MIN_COVERAGE,
  blocker,
  freeArrows,
  generate,
  gradeZoomies,
  ownerMap,
  ray,
  rounds,
  type Arrow,
  type Difficulty,
  type Level,
  zoomiesHint,
} from "./logic";

describe("zoomies", () => {
  for (const level of Object.keys(LEVELS) as Level[]) {
    for (const difficulty of Object.keys(DIFFICULTIES) as Difficulty[]) {
      it(`makes ${difficulty} ${level} boards that can always be cleared`, () => {
        const { size } = LEVELS[level];
        for (let t = 0; t < 5; t++) {
          const board = generate(level, difficulty);
          let arrows = board.arrows;
          expect(gradeZoomies(level, arrows)).toBe(board.difficulty);
          // Arrows don't overlap, bodies are connected, and the neck lines up with the head.
          const owner = ownerMap(size, arrows);
          expect(new Set(arrows.flatMap((a) => a.cells)).size).toBe(
            arrows.flatMap((a) => a.cells).length,
          );
          for (const a of arrows) {
            expect(a.cells.length).toBeGreaterThanOrEqual(2);
            for (let k = 1; k < a.cells.length; k++) {
              const d = Math.abs(a.cells[k] - a.cells[k - 1]);
              expect(d === 1 || d === size).toBe(true);
            }
            const head = a.cells[a.cells.length - 1],
              neck = a.cells[a.cells.length - 2];
            expect(ray(size, neck, a.dir)[0]).toBe(head);
            expect(owner[head]).toBe(a.id);
          }
          // Fairly full.
          expect(owner.filter((o) => o !== -1).length).toBeGreaterThanOrEqual(
            size * size * MIN_COVERAGE,
          );
          // Greedily removing any free arrow clears everything.
          while (arrows.length) {
            const free = freeArrows(size, arrows);
            expect(free.length).toBeGreaterThan(0);
            const pick = free[Math.floor(Math.random() * free.length)];
            arrows = arrows.filter((a) => a !== pick);
          }
        }
      });
    }
  }

  it("grades by clearing rounds", () => {
    for (let t = 0; t < 10; t++) {
      const easy = generate("large", "easy"),
        hard = generate("large", "hard");
      expect(rounds(11, easy.arrows)).toBeLessThan(rounds(11, hard.arrows));
    }
  });

  it("finds the first arrow in the way", () => {
    // 4x4: arrow 0 points right from (0,1); arrow 1 sits at (0,3)-(1,3).
    const arrows: Arrow[] = [
      { id: 0, cells: [0, 1], dir: 1 },
      { id: 1, cells: [7, 3], dir: 0 },
    ];
    const owner = ownerMap(4, arrows);
    expect(blocker(4, arrows[0], owner)).toEqual({ id: 1, distance: 1 });
    expect(blocker(4, arrows[1], owner)).toBeNull();
  });

  it('hints at a free arrow, preferring one that frees others', () => {
    // 4x4: arrow 1 (pointing right along row 0) is blocked by arrow 0 at (0,3); arrow 2 is free but frees nothing.
    const arrows: Arrow[] = [
      { id: 0, cells: [7, 3], dir: 0 },
      { id: 1, cells: [0, 1], dir: 1 },
      { id: 2, cells: [13, 12], dir: 3 },
    ];
    const h = zoomiesHint(4, arrows)!;
    expect(h.arrow.id).toBe(0);
    expect(h.frees.map((a) => a.id)).toEqual([1]);
    expect(h.freeCount).toBe(2);
  });
});
