import { describe, expect, it } from 'vitest';
import wordsText from './words.txt?raw';
import { Dictionary, SIZES, findPath, generateBoard, randomBoard, scoreWord, solveBoard, touching, wordOf } from './logic';

// C A T S
// Qu E N D
// X O R T
// L I P E
const BOARD = ['c', 'a', 't', 's', 'qu', 'e', 'n', 'd', 'x', 'o', 'r', 't', 'l', 'i', 'p', 'e'];
const dict = Dictionary.of(['cat', 'cats', 'ten', 'tend', 'queen', 'quote', 'tenor', 'rot', 'tact', 'sent'], ['cat']);

const isPath = (path: number[]) => new Set(path).size === path.length && path.every((i, k) => k === 0 || touching(4, path[k - 1], i));

describe('word pounce', () => {
  it('finds exactly the words that can be traced', () => {
    const found = solveBoard(BOARD, dict, 3);
    // queen needs two touching e tiles; tact reuses a t; the s and e of sent
    // don't touch; rot's o and t don't touch.
    expect([...found.keys()].sort()).toEqual(['cat', 'cats', 'ten', 'tend', 'tenor']);
    for (const [w, path] of found) {
      expect(isPath(path)).toBe(true);
      expect(wordOf(BOARD, path)).toBe(w);
    }
  });

  it('respects the minimum length', () => {
    expect([...solveBoard(BOARD, dict, 4).keys()].sort()).toEqual(['cats', 'tend', 'tenor']);
  });

  it('traces typed words, with the qu tile', () => {
    expect(findPath(BOARD, 'tenor')).toEqual([2, 5, 6, 9, 10]);
    expect(isPath(findPath(BOARD, 'tenor')!)).toBe(true);
    expect(findPath(BOARD, 'tact')).toBeNull();
    expect(findPath(['qu', 'i', 't', 'e'], 'quite')).toEqual([0, 1, 2, 3]);
    expect(findPath(['qu', 'i', 't', 'e'], 'qite')).toBeNull();
  });

  it('knows common words from the rest', () => {
    expect(dict.has('cats')).toBe(true);
    expect(dict.isCommon('cat')).toBe(true);
    expect(dict.isCommon('cats')).toBe(false);
    expect(dict.has('ca')).toBe(false);
  });

  it('scores longer words higher', () => {
    const pts = [3, 4, 5, 6, 7, 8, 9].map(scoreWord);
    expect(pts.every((p, k) => k === 0 || p > pts[k - 1])).toBe(true);
  });

  it('makes boards with plenty of words from the real list', () => {
    const real = Dictionary.parse(wordsText);
    expect(real.has('kitten')).toBe(true);
    expect(real.isCommon('kitten')).toBe(true);
    expect(real.has('qat')).toBe(false); // q without u can't be spelled
    for (const size of [4, 5] as const) {
      for (let t = 0; t < 10; t++) {
        const { board, words } = generateBoard(size, real);
        expect(board).toHaveLength(size * size);
        expect(words.size).toBeGreaterThanOrEqual(SIZES[size].minWords);
        for (const [w, path] of words) {
          expect(w.length).toBeGreaterThanOrEqual(SIZES[size].minLength);
          expect(wordOf(board, path)).toBe(w);
        }
      }
    }
    expect(randomBoard(5)).toHaveLength(25);
  });
});
