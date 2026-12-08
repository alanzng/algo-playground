import { describe, expect, it } from 'vitest';
import { BIG_SPACES, matchCurve, peopleFor, slotLabel } from './birthdayMath';
import { makeRng } from '../core/random';

describe('birthday math', () => {
  it('P(23 of 365) ≈ 0.5073', () => expect(matchCurve(365, 23)[23].p).toBeCloseTo(0.5073, 4));

  it('curve is monotonic and starts at 0', () => {
    const c = matchCurve(1000, 95);
    expect(c).toHaveLength(96);
    expect(c[0]).toEqual({ n: 0, p: 0 });
    c.slice(1).forEach((pt, i) => expect(pt.p).toBeGreaterThanOrEqual(c[i].p));
  });

  it('50% points', () => expect([365, 1000, 10000, 65536].map((s) => peopleFor(s, 0.5))).toEqual([23, 38, 119, 302]));

  it('99% point for birthdays', () => expect(peopleFor(365, 0.99)).toBe(57));

  it('p is 1 past the pigeonhole', () => expect(matchCurve(2, 3)[3].p).toBe(1));

  it('labels', () => {
    expect(slotLabel(365, 0)).toBe('Jan 1');
    expect(slotLabel(365, 154)).toBe('Jun 4');
    expect(slotLabel(365, 364)).toBe('Dec 31');
    expect(slotLabel(1000, 417)).toBe('bucket 417');
    expect(slotLabel(10000, 42)).toBe('PIN 0042');
    expect(slotLabel(65536, 0x1a2f)).toBe('ID 0x1A2F');
    expect(slotLabel(50, 7)).toBe('slot 7');
  });

  it('lists the four big spaces', () => {
    expect(BIG_SPACES.map((b) => b.approx)).toEqual(['~77,000', '~19,000', '~5 billion', '~2.7 × 10¹⁸']);
  });
});

describe('seeded rng', () => {
  it('is deterministic, in range, and varied for seed 0, negative and huge', () => {
    for (const seed of [0, -5, 2 ** 40, 7]) {
      const a = makeRng(seed);
      const b = makeRng(seed);
      const xs = Array.from({ length: 50 }, () => a.randrange(365));
      expect(xs).toEqual(Array.from({ length: 50 }, () => b.randrange(365)));
      expect(xs.every((x) => Number.isInteger(x) && x >= 0 && x < 365)).toBe(true);
      expect(new Set(xs).size).toBeGreaterThan(30);
    }
  });

  it('different seeds give different sequences', () => {
    const a = makeRng(1);
    const b = makeRng(2);
    expect(Array.from({ length: 5 }, () => a.randrange(1000))).not.toEqual(Array.from({ length: 5 }, () => b.randrange(1000)));
  });
});
