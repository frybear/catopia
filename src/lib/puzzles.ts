// Makes puzzles in a background worker, one job at a time, so a slow puzzle
// doesn't freeze the page. After each puzzle it makes the next one with the
// same settings ahead of time, so "New puzzle" is usually instant. Without
// worker support it falls back to making puzzles right here.

import { generate, type PuzzleFor, type PuzzleRequest } from './generate';

interface Job {
  req: PuzzleRequest;
  key: string;
  prefetch: boolean;
  resolve: (p: unknown) => void;
  reject: (e: unknown) => void;
}

let worker: Worker | null | undefined;
let queue: Job[] = [];
let running: Job | null = null;
/** Puzzles made (or being made) ahead of time, by request. */
const ready = new Map<string, Promise<unknown>>();

const keyOf = (req: PuzzleRequest) => JSON.stringify(req);

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./puzzle.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => finish((job) => job.resolve(e.data));
    worker.onerror = (e) => {
      e.preventDefault();
      worker = null; // give up on workers; make this and later puzzles here
      const job = running;
      running = null;
      if (job) queue.unshift(job);
      pump();
    };
  } catch {
    worker = null;
  }
  return worker;
}

function finish(settle: (job: Job) => void) {
  const job = running;
  running = null;
  if (job) settle(job);
  pump();
}

function pump() {
  if (running || !queue.length) return;
  running = queue.shift()!;
  const w = getWorker();
  if (w) {
    w.postMessage(running.req);
    return;
  }
  const job = running;
  // Let the page draw (for example a "making a puzzle" note) before the work starts.
  setTimeout(() => {
    try {
      const p = generate(job.req);
      finish((j) => j.resolve(p));
    } catch (err) {
      finish((j) => j.reject(err));
    }
  }, 0);
}

function enqueue(req: PuzzleRequest, prefetch: boolean): Promise<unknown> {
  return new Promise((resolve, reject) => {
    queue.push({ req, key: keyOf(req), prefetch, resolve, reject });
    pump();
  });
}

/** Starts making one puzzle ahead of time, unless one is already waiting. */
export function prefetch(req: PuzzleRequest) {
  const key = keyOf(req);
  if (ready.has(key)) return;
  // Keep at most one waiting puzzle per game.
  for (const k of ready.keys()) if (k !== key && JSON.parse(k).game === req.game) ready.delete(k);
  const p = enqueue(req, true);
  p.catch(() => ready.delete(key));
  ready.set(key, p);
}

/** A fresh puzzle for these settings. */
export function nextPuzzle<R extends PuzzleRequest>(req: R): Promise<PuzzleFor<R>> {
  const key = keyOf(req);
  let p = ready.get(key);
  ready.delete(key);
  if (!p) {
    // A real request goes first: drop ahead-of-time work for other settings.
    queue = queue.filter((j) => !j.prefetch);
    for (const k of ready.keys()) if (k !== key) ready.delete(k);
    if (running?.prefetch && worker) {
      worker.terminate();
      worker = undefined;
      running = null;
    }
    p = enqueue(req, false);
  }
  p.then(() => prefetch(req), () => {});
  return p as Promise<PuzzleFor<R>>;
}
