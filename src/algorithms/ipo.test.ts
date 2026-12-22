import { describe, expect, it } from 'vitest';
import { ipo } from './ipo';
import { makeRng } from '../core/random';
import type { IpoView, Step } from '../core/types';

type Input = { k: number; w: number; profits: number[]; capital: number[] };
const run = (k: string, w: string, profits: string, capital: string) => ipo.run(ipo.parse({ k, w, profits, capital }));
const viewOf = (s: Step) => s.view as IpoView;
const final = (steps: Step[]) => viewOf(steps[steps.length - 1]).w;

/** Every order of at most k affordable projects, tried in full. */
function bruteForce({ k, w, profits, capital }: Input): number {
  const go = (used: number, w: number, left: number): number => {
    let best = w;
    if (!left) return best;
    profits.forEach((p, i) => {
      if (!(used & (1 << i)) && capital[i] <= w) best = Math.max(best, go(used | (1 << i), w + p, left - 1));
    });
    return best;
  };
  return go(0, w, k);
}

/** locked after heapify, then locked and ready after each pick, as real Python's heapq left them. */
const PYTHON = [
  {
    k: 3, w: 1, profits: [1, 3, 2, 4, 6, 9, 2], capital: [0, 1, 1, 2, 3, 5, 8],
    heapified: '[(0, 1), (1, 3), (1, 2), (2, 4), (3, 6), (5, 9), (8, 2)]',
    locked: ['[(2, 4), (3, 6), (5, 9), (8, 2)]', '[(5, 9), (8, 2)]', '[]'],
    ready: ['[-2, -1]', '[-4, -1, -2]', '[-4, -2, -2, -1]'],
    final: 19,
  },
  {
    k: 2, w: 0, profits: [1, 2, 3], capital: [0, 1, 1],
    heapified: '[(0, 1), (1, 2), (1, 3)]',
    locked: ['[(1, 2), (1, 3)]', '[]'],
    ready: ['[]', '[-2]'],
    final: 4,
  },
  {
    k: 6, w: 2, profits: [4, 2, 2, 0, 5, 8, 7, 9, 1], capital: [5, 8, 9, 11, 0, 11, 6, 2, 11],
    heapified: '[(0, 5), (2, 9), (6, 7), (5, 4), (8, 2), (11, 8), (9, 2), (11, 0), (11, 1)]',
    locked: ['[(5, 4), (8, 2), (6, 7), (11, 0), (11, 1), (11, 8), (9, 2)]', '[]', '[]', '[]', '[]', '[]'],
    ready: ['[-5]', '[-7, -4, -5, -2, -2, 0, -1]', '[-5, -4, -1, -2, -2, 0]', '[-4, -2, -1, -2, 0]', '[-2, -2, -1, 0]', '[-2, 0, -1]'],
    final: 37,
  },
  {
    k: 5, w: 1, profits: [2, 3, 0, 1, 2, 8, 9, 1, 6], capital: [12, 11, 1, 4, 3, 10, 3, 11, 12],
    heapified: '[(1, 0), (3, 2), (3, 9), (4, 1), (11, 3), (10, 8), (12, 2), (11, 1), (12, 6)]',
    locked: ['[(3, 2), (4, 1), (3, 9), (11, 1), (11, 3), (10, 8), (12, 2), (12, 6)]'],
    ready: ['[]'],
    final: 1,
  },
  {
    k: 2, w: 2, profits: [3, 6, 4, 5, 0, 3, 0, 6, 0], capital: [6, 7, 2, 0, 3, 6, 11, 1, 9],
    heapified: '[(0, 5), (1, 6), (2, 4), (6, 3), (3, 0), (6, 3), (11, 0), (7, 6), (9, 0)]',
    locked: ['[(3, 0), (6, 3), (6, 3), (11, 0), (9, 0), (7, 6)]', '[(9, 0), (11, 0)]'],
    ready: ['[-5, -4]', '[-5, -4, 0, -3, -3]'],
    final: 14,
  },
];

const randomInput = (rng: ReturnType<typeof makeRng>, most = 12): Input => {
  const n = 1 + rng.randrange(most);
  return {
    k: 1 + rng.randrange(n + 2 > 12 ? 12 : n + 2),
    w: rng.randrange(6),
    profits: Array.from({ length: n }, () => rng.randrange(10)),
    capital: Array.from({ length: n }, () => rng.randrange(15)),
  };
};

describe('IPO', () => {
  it('matches LeetCode examples 1 and 2', () => {
    expect(final(run('2', '0', '1, 2, 3', '0, 1, 1'))).toBe(4);
    expect(final(run('3', '0', '1, 2, 3', '0, 1, 2'))).toBe(6);
  });

  it('leaves the same heap lists as Python heapq', () => {
    for (const { heapified, locked, ready, final: want, ...input } of PYTHON) {
      const steps = ipo.run(input);
      expect(steps.find((s) => s.line === 5)!.vars.locked).toBe(heapified);
      const picks = steps.filter((s) => s.line === 13);
      expect(picks.map((s) => s.vars.locked)).toEqual(locked);
      expect(picks.map((s) => s.vars.ready)).toEqual(ready);
      expect(final(steps)).toBe(want);
    }
  });

  it('ends with the most capital any choice of projects reaches', () => {
    const rng = makeRng(502);
    for (let trial = 0; trial < 500; trial++) {
      const input = randomInput(rng, 7);
      expect(final(ipo.run(input))).toBe(bruteForce(input));
    }
  });

  it('keeps both heaps in order and every project in one place', () => {
    const rng = makeRng(21);
    for (let trial = 0; trial < 200; trial++) {
      const input = randomInput(rng);
      const { profits, capital } = input;
      for (const s of ipo.run(input)) {
        const v = viewOf(s);
        // locked: min-heap on (capital, profit). ready: max-heap on profit.
        const tupleLe = (a: number, b: number) => capital[a] < capital[b] || (capital[a] === capital[b] && profits[a] <= profits[b]);
        // Line 4 shows the list before heapify, in input order.
        if (s.line !== 4) expect(v.locked.every((id, i) => i === 0 || tupleLe(v.locked[(i - 1) >> 1], id))).toBe(true);
        expect(v.ready.every((id, i) => i === 0 || profits[v.ready[(i - 1) >> 1]] >= profits[id])).toBe(true);
        const all = [...v.locked, ...v.ready, ...v.done, ...(v.loose === undefined ? [] : [v.loose])].sort((a, b) => a - b);
        expect(all).toEqual(profits.map((_, i) => i));
        // Capital is never spent: w is the start plus every finished profit.
        expect(v.w).toBe(input.w + v.done.reduce((sum, id) => sum + profits[id], 0));
        // Everything in ready is affordable, and it never finishes more than k.
        for (const id of v.ready) expect(capital[id]).toBeLessThanOrEqual(v.w);
        expect(v.done.length).toBeLessThanOrEqual(input.k);
        expect(v.locked.length).toBeLessThanOrEqual(2 ** v.stackRows.locked - 1);
        expect(v.ready.length).toBeLessThanOrEqual(2 ** v.stackRows.ready - 1);
        expect(v.rows).toBeLessThanOrEqual(4);
        expect(Math.max(v.w, ...capital)).toBeLessThanOrEqual(v.scale);
      }
    }
  });

  it('stops early when nothing is affordable', () => {
    const steps = run('3', '0', '5, 6', '1, 2');
    expect(steps.some((s) => s.line === 12 && /nothing ever will be/.test(s.caption))).toBe(true);
    expect(final(steps)).toBe(0);
  });

  it('writes captions without gaps', () => {
    const rng = makeRng(8);
    for (let trial = 0; trial < 100; trial++)
      for (const s of ipo.run(randomInput(rng))) expect(s.caption).not.toMatch(/undefined|NaN/);
  });

  it('rejects bad input with a reason', () => {
    const ok = { k: '2', w: '0', profits: '1, 2', capital: '0, 1' };
    expect(() => ipo.parse({ ...ok, capital: '0' })).toThrow(/one of each per project/);
    expect(() => ipo.parse({ ...ok, profits: Array(13).fill(1).join(', '), capital: Array(13).fill(0).join(', ') })).toThrow(/Keep it to 12/);
    expect(() => ipo.parse({ ...ok, profits: '1, 100' })).toThrow(/0 to 99/);
    expect(() => ipo.parse({ ...ok, k: '0' })).toThrow(/1 to 12/);
    expect(() => ipo.parse({ ...ok, w: '-1' })).toThrow(/0 to 99/);
  });
});
