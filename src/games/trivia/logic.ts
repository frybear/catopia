import { QUESTIONS, type Question } from './questions';

export const ROUND_LENGTH = 10;

export interface RoundQuestion {
  question: Question;
  /** The answers in the order shown, right one included. */
  options: string[];
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Picks questions for a round, in random order with shuffled answers.
 * Questions in `recent` are used only if there aren't enough others.
 */
export function newRound(
  rng: () => number = Math.random,
  length = ROUND_LENGTH,
  recent: ReadonlySet<string> = new Set(),
): RoundQuestion[] {
  const fresh = shuffle(QUESTIONS.filter((q) => !recent.has(q.question)), rng);
  const seen = shuffle(QUESTIONS.filter((q) => recent.has(q.question)), rng);
  return [...fresh, ...seen].slice(0, length).map((question) => ({
    question,
    options: shuffle([question.answer, ...question.wrong], rng),
  }));
}
