import { generate, type PuzzleRequest } from './generate';

self.onmessage = (e: MessageEvent<PuzzleRequest>) => {
  self.postMessage(generate(e.data));
};
