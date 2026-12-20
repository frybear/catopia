// Builds the Word Pounce word list from SCOWL (via wordlist-english), leaving
// out rude words (via naughty-words). Run with: node scripts/build-words.mjs
//
// Output: src/games/wordpounce/words.txt, two sorted, newline-separated
// sections split by a blank line: common words first (shown as "missed"
// at the end of a round), then the other accepted words.

import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const wordlist = require('wordlist-english');
const rude = new Set(require('naughty-words/en.json'));

const COMMON_UP_TO = 35;
const ACCEPT_UP_TO = 60;
const LEVELS = [10, 20, 35, 40, 50, 55, 60, 70, 80, 95];

/** Rude words, and their plain plurals and -ed/-ing forms. */
const isRude = (w) =>
  rude.has(w) || ['s', 'es', 'ed', 'ing', 'er', 'ers', 'y'].some((end) => w.endsWith(end) && rude.has(w.slice(0, -end.length)));

const common = new Set(), other = new Set();
for (const level of LEVELS.filter((l) => l <= ACCEPT_UP_TO)) {
  for (const dialect of ['', 'american/', 'british/', 'canadian/']) {
    for (const w of wordlist[`english/${dialect}${level}`] ?? []) {
      if (!/^[a-z]{3,16}$/.test(w) || isRude(w)) continue;
      // A q must be followed by u: the board has a "Qu" tile and no plain Q.
      if (/q(?!u)/.test(w)) continue;
      (level <= COMMON_UP_TO ? common : other).add(w);
    }
  }
}
for (const w of common) other.delete(w);

const out = [...common].sort().join('\n') + '\n\n' + [...other].sort().join('\n') + '\n';
writeFileSync(new URL('../src/games/wordpounce/words.txt', import.meta.url), out);

const scowl = readFileSync(require.resolve('wordlist-english/Copyright'), 'utf8');
writeFileSync(new URL('../src/games/wordpounce/WORDS-LICENSE.txt', import.meta.url), scowl);
console.log(`${common.size} common + ${other.size} other words, ${(out.length / 1024).toFixed(0)} KB`);
