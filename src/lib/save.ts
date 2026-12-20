// Player progress: kept in localStorage for now, and movable between devices
// with an export code. Everything here is plain data so it can later be stored
// in a database (e.g. Supabase) without changes to its shape.

import { parseLook, type CatLook } from './look';

export const SAVE_VERSION = 1;
const STORAGE_KEY = 'catopia.save';
const EXPORT_PREFIX = 'CATOPIA1:';

export interface CatData {
  id: string;
  name: string;
  /** Position in the room as fractions (0..1) of its width and height; y is where the paws touch the floor. */
  x: number;
  y: number;
  adoptedAt: number;
  look: CatLook;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  updatedAt: number;
  cats: CatData[];
  /** Fastest wins in seconds, keyed by game and level, e.g. "minesweeper:easy". */
  bestTimes: Record<string, number>;
  /** Highest scores, keyed by game, e.g. "trivia". */
  highScores: Record<string, number>;
  /** On/off options, e.g. "minesweeper.noGuess". Missing means the game's default. */
  settings: Record<string, boolean>;
}

export function emptySave(): SaveData {
  return { version: SAVE_VERSION, updatedAt: Date.now(), cats: [], bestTimes: {}, highScores: {}, settings: {} };
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Checks untrusted data (from storage or an import) and returns a clean save, or throws. */
export function parseSave(raw: unknown): SaveData {
  if (typeof raw !== 'object' || raw === null) throw new Error('Save data is not an object');
  const obj = raw as Record<string, unknown>;
  if (obj.version !== SAVE_VERSION) throw new Error(`Unsupported save version: ${String(obj.version)}`);
  if (!Array.isArray(obj.cats)) throw new Error('Save data has no cat list');
  const cats = obj.cats.map((c, i): CatData => {
    const cat = c as Record<string, unknown>;
    if (typeof cat?.id !== 'string' || typeof cat.name !== 'string') throw new Error(`Cat ${i} is malformed`);
    const x = Number(cat.x), y = Number(cat.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`Cat ${i} has no position`);
    return {
      id: cat.id,
      name: cat.name.slice(0, 40),
      x: clamp01(x),
      y: clamp01(y),
      adoptedAt: Number(cat.adoptedAt) || Date.now(),
      look: parseLook(cat.look),
    };
  });
  const bestTimes: Record<string, number> = {};
  if (typeof obj.bestTimes === 'object' && obj.bestTimes !== null) {
    for (const [key, value] of Object.entries(obj.bestTimes)) {
      const seconds = Number(value);
      if (key.length <= 40 && Number.isFinite(seconds) && seconds > 0) bestTimes[key] = seconds;
    }
  }
  const highScores: Record<string, number> = {};
  if (typeof obj.highScores === 'object' && obj.highScores !== null) {
    for (const [key, value] of Object.entries(obj.highScores)) {
      const score = Number(value);
      if (key.length <= 40 && Number.isFinite(score) && score >= 0) highScores[key] = score;
    }
  }
  const settings: Record<string, boolean> = {};
  if (typeof obj.settings === 'object' && obj.settings !== null) {
    for (const [key, value] of Object.entries(obj.settings)) {
      if (key.length <= 40 && typeof value === 'boolean') settings[key] = value;
    }
  }
  return { version: SAVE_VERSION, updatedAt: Number(obj.updatedAt) || Date.now(), cats, bestTimes, highScores, settings };
}

export function loadSave(storage: Storage = localStorage): SaveData {
  const text = storage.getItem(STORAGE_KEY);
  if (!text) return emptySave();
  try {
    return parseSave(JSON.parse(text));
  } catch (err) {
    console.warn('Ignoring unreadable save', err);
    return emptySave();
  }
}

export function writeSave(data: SaveData, storage: Storage = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify({ ...data, updatedAt: Date.now() }));
}

function toBase64Url(text: string): string {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
}

/** A copy-pasteable code holding the whole save. */
export function encodeExport(data: SaveData): string {
  return EXPORT_PREFIX + toBase64Url(JSON.stringify(data));
}

export function decodeExport(code: string): SaveData {
  const trimmed = code.replace(/\s+/g, '');
  if (!trimmed.startsWith(EXPORT_PREFIX)) throw new Error("That doesn't look like a Catopia save code");
  let json: unknown;
  try {
    json = JSON.parse(fromBase64Url(trimmed.slice(EXPORT_PREFIX.length)));
  } catch {
    throw new Error('The save code is incomplete or damaged');
  }
  return parseSave(json);
}
