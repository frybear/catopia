import { describe, expect, it } from 'vitest';
import { QUESTIONS } from './questions';
import { ROUND_LENGTH, newRound } from './logic';

describe('trivia questions', () => {
  it('has enough questions for several rounds, with no repeats', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(ROUND_LENGTH * 3);
    expect(new Set(QUESTIONS.map((q) => q.question)).size).toBe(QUESTIONS.length);
  });

  it('gives each question four different answers and a fact', () => {
    for (const q of QUESTIONS) {
      const all = [q.answer, ...q.wrong].map((a) => a.toLowerCase());
      expect(new Set(all).size, q.question).toBe(4);
      expect(q.fact.length, q.question).toBeGreaterThan(10);
    }
  });
});

describe('trivia rounds', () => {
  it('has ten different questions, each with its answers shuffled in', () => {
    const round = newRound();
    expect(round).toHaveLength(ROUND_LENGTH);
    expect(new Set(round.map((r) => r.question.question)).size).toBe(ROUND_LENGTH);
    for (const r of round) {
      expect(r.options).toHaveLength(4);
      expect(r.options).toContain(r.question.answer);
    }
  });

  it('puts the right answer in every position over many rounds', () => {
    const positions = new Set<number>();
    for (let i = 0; i < 50; i++) for (const r of newRound()) positions.add(r.options.indexOf(r.question.answer));
    expect(positions).toEqual(new Set([0, 1, 2, 3]));
  });

  it('avoids recently asked questions when it can', () => {
    const first = newRound();
    const recent = new Set(first.map((r) => r.question.question));
    const next = newRound(Math.random, ROUND_LENGTH, recent);
    for (const r of next) expect(recent.has(r.question.question)).toBe(false);
  });
});
