import { describe, expect, it } from 'vitest';
import { BLOOM_CODE, LINE, falsePositiveRate, fnv1a, indexesFor, labelText } from './bloomMath';

describe('bloom math', () => {
  it('fnv1a matches the reference FNV-1a 32-bit values', () => {
    expect(fnv1a('', 2166136261)).toBe(2166136261);
    expect(fnv1a('a', 2166136261)).toBe(0xe40c292c);
    expect(fnv1a('foobar', 2166136261)).toBe(0xbf9cf968);
  });

  it('indexes are k long, in range, and the step is never a multiple of m', () => {
    for (let m = 8; m <= 64; m++)
      for (const w of ['apple', 'kiwi', 'x', 'a long-ish word']) {
        const ix = indexesFor(w, m, 8);
        expect(ix).toHaveLength(8);
        for (const i of ix) expect(i >= 0 && i < m).toBe(true);
        expect(new Set(ix).size).toBeGreaterThan(1);
      }
  });

  it('known words map to the indexes the Python in the code panel gives', () => {
    expect(indexesFor('apple', 32, 3)).toEqual([31, 6, 13]);
    expect(indexesFor('kiwi', 13, 4)).toEqual([10, 7, 4, 1]);
  });

  it('the rate follows (1 - e^(-kn/m))^k', () => {
    expect(falsePositiveRate(32, 3, 0)).toBe(0);
    expect(falsePositiveRate(32, 3, 8)).toBeCloseTo((1 - Math.exp(-24 / 32)) ** 3, 10);
  });

  it('labels on a shared bit are joined', () => {
    expect(labelText(['h1'])).toBe('h1');
    expect(labelText(['h2', 'h5'])).toBe('h2·h5');
  });

  it('step lines point at the right code', () => {
    expect(BLOOM_CODE[LINE.start - 1]).toContain('bits = [0] * m');
    expect(BLOOM_CODE[LINE.add - 1]).toContain('bits[i] = 1');
    expect(BLOOM_CODE[LINE.done - 1]).toContain('all(');
    expect(BLOOM_CODE[LINE.maybe - 1]).toContain('"maybe"');
    expect(BLOOM_CODE[LINE.no - 1]).toContain('"definitely not"');
  });
});
