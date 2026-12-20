// Word Pounce: find words by chaining touching letters (sideways, up, down or
// diagonally) on a square board, without using a letter twice in one word.

export type Size = 4 | 5;

export const SIZES: Record<Size, { label: string; minLength: number; seconds: number; minWords: number }> = {
  4: { label: '4×4', minLength: 3, seconds: 180, minWords: 40 },
  5: { label: '5×5', minLength: 4, seconds: 180, minWords: 70 },
};

/** Points for a word of this length. */
export function scoreWord(length: number): number {
  if (length <= 3) return 1;
  if (length === 4) return 2;
  if (length === 5) return 3;
  if (length === 6) return 5;
  if (length === 7) return 7;
  return 10 + (length - 8) * 3;
}

// ---- dictionary ------------------------------------------------------------

interface Node {
  next: Map<string, Node>;
  /** 0 = not a word, 1 = an accepted word, 2 = a common word. */
  word: 0 | 1 | 2;
}

const newNode = (): Node => ({ next: new Map(), word: 0 });

export class Dictionary {
  private root = newNode();
  size = 0;

  /** Text in the words.txt format: common words, a blank line, then other words. */
  static parse(text: string): Dictionary {
    const dict = new Dictionary();
    const [common, other = ''] = text.split('\n\n');
    for (const w of common.split('\n')) if (w) dict.add(w, 2);
    for (const w of other.split('\n')) if (w) dict.add(w, 1);
    return dict;
  }

  static of(words: string[], common: string[] = []): Dictionary {
    const dict = new Dictionary();
    for (const w of words) dict.add(w, 1);
    for (const w of common) dict.add(w, 2);
    return dict;
  }

  add(word: string, kind: 1 | 2) {
    let n = this.root;
    for (const ch of word) {
      let child = n.next.get(ch);
      if (!child) n.next.set(ch, (child = newNode()));
      n = child;
    }
    if (!n.word) this.size++;
    n.word = Math.max(n.word, kind) as 1 | 2;
  }

  /** The node after following `text`, or null. */
  find(text: string, from: Node = this.root): Node | null {
    let n: Node | undefined = from;
    for (const ch of text) {
      n = n.next.get(ch);
      if (!n) return null;
    }
    return n;
  }

  has(word: string): boolean {
    return !!this.find(word)?.word;
  }

  isCommon(word: string): boolean {
    return this.find(word)?.word === 2;
  }

  get start(): Node {
    return this.root;
  }
}

// ---- board -----------------------------------------------------------------

/** A board is a list of tiles, row by row. A tile is one letter, or "qu". */
export type Board = string[];

/** How often each tile turns up (roughly English letter frequency). */
const WEIGHTS: Record<string, number> = {
  e: 12, a: 9, i: 8, o: 8, t: 7, n: 6, r: 6, s: 6, l: 4, u: 4, d: 4, h: 3, g: 3, c: 3,
  m: 3, p: 2, b: 2, f: 2, y: 2, w: 2, k: 1, v: 1, x: 0.5, j: 0.5, z: 0.5, qu: 0.6,
};
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
const TILES = Object.keys(WEIGHTS);
const TOTAL = TILES.reduce((s, t) => s + WEIGHTS[t], 0);

type Rng = () => number;

function randomTile(rng: Rng): string {
  let x = rng() * TOTAL;
  for (const t of TILES) {
    x -= WEIGHTS[t];
    if (x < 0) return t;
  }
  return 'e';
}

/** The up-to-8 touching tiles of each tile. */
const neighborCache = new Map<number, number[][]>();
export function neighbors(size: number): number[][] {
  let n = neighborCache.get(size);
  if (!n) {
    n = Array.from({ length: size * size }, (_, i) => {
      const r = Math.floor(i / size), c = i % size;
      const out: number[] = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr, cc = c + dc;
          if ((dr || dc) && rr >= 0 && rr < size && cc >= 0 && cc < size) out.push(rr * size + cc);
        }
      }
      return out;
    });
    neighborCache.set(size, n);
  }
  return n;
}

export const touching = (size: number, a: number, b: number) =>
  a !== b && Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1 && Math.abs((a % size) - (b % size)) <= 1;

/** A random board with a sensible number of vowels. */
export function randomBoard(size: Size, rng: Rng = Math.random): Board {
  const n = size * size;
  for (;;) {
    const board = Array.from({ length: n }, () => randomTile(rng));
    const vowels = board.filter((t) => VOWELS.has(t) || t === 'qu').length;
    const counts = new Map<string, number>();
    for (const t of board) counts.set(t, (counts.get(t) ?? 0) + 1);
    const tooMany = [...counts].some(([t, k]) => k > (VOWELS.has(t) || t === 's' ? 3 : 2) + (size === 5 ? 1 : 0));
    if (vowels >= n * 0.3 && vowels <= n * 0.5 && !tooMany) return board;
  }
}

/** Every word on the board, with one path (tile indexes) for each. */
export function solveBoard(board: Board, dict: Dictionary, minLength: number): Map<string, number[]> {
  const size = Math.round(Math.sqrt(board.length));
  const adj = neighbors(size);
  const found = new Map<string, number[]>();
  const used = new Array(board.length).fill(false);
  const path: number[] = [];
  const walk = (i: number, node: Node, word: string) => {
    const next = dict.find(board[i], node);
    if (!next) return;
    const w = word + board[i];
    used[i] = true;
    path.push(i);
    if (next.word && w.length >= minLength && !found.has(w)) found.set(w, [...path]);
    for (const j of adj[i]) if (!used[j]) walk(j, next, w);
    path.pop();
    used[i] = false;
  };
  for (let i = 0; i < board.length; i++) walk(i, dict.start, '');
  return found;
}

/** Makes a board with at least the size's minimum number of words. */
export function generateBoard(size: Size, dict: Dictionary, rng: Rng = Math.random): { board: Board; words: Map<string, number[]> } {
  const { minLength, minWords } = SIZES[size];
  let best: { board: Board; words: Map<string, number[]> } | null = null;
  for (let attempt = 0; attempt < 200; attempt++) {
    const board = randomBoard(size, rng);
    const words = solveBoard(board, dict, minLength);
    if (!best || words.size > best.words.size) best = { board, words };
    if (words.size >= minWords) break;
  }
  return best!;
}

/** A path spelling `word` on the board, or null. Used when the player types. */
export function findPath(board: Board, word: string): number[] | null {
  const size = Math.round(Math.sqrt(board.length));
  const adj = neighbors(size);
  const used = new Array(board.length).fill(false);
  const path: number[] = [];
  const walk = (i: number, at: number): boolean => {
    const tile = board[i];
    if (!word.startsWith(tile, at)) return false;
    used[i] = true;
    path.push(i);
    const end = at + tile.length;
    if (end === word.length) return true;
    for (const j of adj[i]) if (!used[j] && walk(j, end)) return true;
    path.pop();
    used[i] = false;
    return false;
  };
  for (let i = 0; i < board.length; i++) if (walk(i, 0)) return path;
  return null;
}

export const wordOf = (board: Board, path: number[]) => path.map((i) => board[i]).join('');
