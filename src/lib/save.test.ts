import { describe, expect, it } from 'vitest';
import { decodeExport, emptySave, encodeExport, loadSave, parseSave, writeSave, type SaveData } from './save';

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() { return this.items.size; }
  clear() { this.items.clear(); }
  getItem(k: string) { return this.items.get(k) ?? null; }
  key(i: number) { return [...this.items.keys()][i] ?? null; }
  removeItem(k: string) { this.items.delete(k); }
  setItem(k: string, v: string) { this.items.set(k, v); }
}

const sample: SaveData = {
  version: 1,
  updatedAt: 123,
  cats: [{ id: 'a', name: 'Mochi 🍡', x: 0.25, y: 0.5, adoptedAt: 100, look: { coat: 'gray', pattern: 'solid', face: 'derp', size: 1.1 } }],
  bestTimes: { 'minesweeper:easy': 42.5 },
  highScores: { trivia: 8 },
  settings: { 'minesweeper.noGuess': false },
};

describe('save', () => {
  it('round-trips through storage', () => {
    const storage = new MemoryStorage();
    writeSave(sample, storage);
    expect(loadSave(storage).cats).toEqual(sample.cats);
  });

  it('starts empty when nothing or garbage is stored', () => {
    const storage = new MemoryStorage();
    expect(loadSave(storage).cats).toEqual([]);
    storage.setItem('catopia.save', '{not json');
    expect(loadSave(storage).cats).toEqual([]);
  });

  it('round-trips through an export code, including non-ASCII names', () => {
    const code = encodeExport(sample);
    expect(code.startsWith('CATOPIA1:')).toBe(true);
    expect(decodeExport(code)).toEqual(sample);
    // Line breaks added by a chat app or email are ignored.
    expect(decodeExport(code.slice(0, 20) + '\n ' + code.slice(20))).toEqual(sample);
  });

  it('rejects codes that are not save codes or are damaged', () => {
    expect(() => decodeExport('hello')).toThrow(/doesn't look like/);
    expect(() => decodeExport(encodeExport(sample).slice(0, 30))).toThrow(/damaged/);
  });

  it('rejects unknown versions and clamps positions', () => {
    expect(() => parseSave({ ...emptySave(), version: 99 })).toThrow(/version/);
    const parsed = parseSave({ version: 1, cats: [{ id: 'b', name: 'Bean', x: 5, y: -1 }] });
    expect(parsed.cats[0]).toMatchObject({ x: 1, y: 0 });
  });
});

describe('cat looks in saves', () => {
  it('gives cats saved before looks existed the original orange tabby look', () => {
    const parsed = parseSave({ version: 1, cats: [{ id: 'c', name: 'Old', x: 0.5, y: 0.5 }] });
    expect(parsed.cats[0].look).toEqual({ coat: 'orange', pattern: 'tabby', face: 'cute', size: 1 });
  });

  it('cleans up unknown coats, stripes on solid-only coats and odd sizes', () => {
    const parsed = parseSave({
      version: 1,
      cats: [
        { id: 'd', name: 'A', x: 0, y: 0, look: { coat: 'plaid', pattern: 'tabby', size: 9 } },
        { id: 'e', name: 'B', x: 0, y: 0, look: { coat: 'black', pattern: 'tabby', size: 0.9 } },
      ],
    });
    expect(parsed.cats[0].look).toEqual({ coat: 'orange', pattern: 'tabby', face: 'cute', size: 1.15 });
    expect(parsed.cats[1].look).toEqual({ coat: 'black', pattern: 'solid', face: 'cute', size: 0.9 });
  });
});

describe('best times in saves', () => {
  it('defaults to none for older saves and drops bad values', () => {
    expect(parseSave({ version: 1, cats: [] }).bestTimes).toEqual({});
    const parsed = parseSave({ version: 1, cats: [], bestTimes: { 'minesweeper:easy': 30, bad: 'x', neg: -1 } });
    expect(parsed.bestTimes).toEqual({ 'minesweeper:easy': 30 });
  });

  it('keeps only sensible high scores', () => {
    expect(parseSave({ version: 1, cats: [] }).highScores).toEqual({});
    expect(parseSave({ version: 1, cats: [], highScores: { trivia: 7, bad: 'x', neg: -2 } }).highScores).toEqual({ trivia: 7 });
  });

  it('keeps only on/off settings', () => {
    expect(parseSave({ version: 1, cats: [] }).settings).toEqual({});
    const parsed = parseSave({ version: 1, cats: [], settings: { 'minesweeper.noGuess': false, odd: 'yes' } });
    expect(parsed.settings).toEqual({ 'minesweeper.noGuess': false });
  });
});
