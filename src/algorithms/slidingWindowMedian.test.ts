import { describe, expect, it } from 'vitest';
import { slidingWindowMedian } from './slidingWindowMedian';
import { pyFloat } from './heapq';
import { makeRng } from '../core/random';
import type { Step, WindowMedianView } from '../core/types';

const run = (nums: string, k: string) => slidingWindowMedian.run(slidingWindowMedian.parse({ nums, k }));
const viewOf = (s: Step) => s.view as WindowMedianView;
const result = (steps: Step[]) => viewOf(steps[steps.length - 1]).result;
/** The steps that read a median: line 15 for the first window, 36 for the rest. */
const medianSteps = (steps: Step[]) => steps.filter((s) => s.line === 15 || s.line === 36);

/** The definition, done slowly: sort each window and take the middle. */
function reference(nums: number[], k: number) {
  return Array.from({ length: nums.length - k + 1 }, (_, i) => {
    const w = nums.slice(i, i + k).sort((a, b) => a - b);
    const m = k >> 1;
    return pyFloat(k % 2 ? w[m] : (w[m - 1] + w[m]) / 2);
  });
}

/** lo and hi as real Python's heapq lists (lo negated) when each window's median is read. */
const PYTHON = [
  {
    nums: [1, 3, -1, -3, 5, 3, 6, 7],
    k: 3,
    lo: [[-1, 1], [1, 3], [1, 3], [-3, 3, 1], [-5, -3, 1, 3], [-6, -5, 1, 3, -3]],
    hi: [[3], [3], [5], [5], [6], [7]],
  },
  {
    nums: [1, 2, 3, 4, 2, 3, 1, 4, 2],
    k: 3,
    lo: [[-2, -1], [-3, -1, -2], [-3, -2, -2, -1], [-3, -2, -2, -1], [-2, -1, -1], [-3, -2, -1, -1], [-2, -1, -1]],
    hi: [[3], [4], [4], [4], [3, 4], [4], [4]],
  },
  {
    nums: [5, 2, 8, 1, 9, 3, 7],
    k: 4,
    lo: [[-2, -1], [-2, -1], [-3, -1, -2], [-3, -1, -2]],
    hi: [[5, 8], [8, 9], [8, 9], [7, 9, 8]],
  },
  {
    nums: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    k: 3,
    lo: [[-2, -1], [-3, -1, -2], [-4, -3, -2, -1], [-5, -4, -2, -1, -3], [-6, -4, -5, -1, -3, -2], [-7, -4, -6, -1, -3, -2, -5], [-8, -7, -6, -4, -3, -2, -5, -1], [-9, -8, -6, -7, -3, -2, -5, -1, -4]],
    hi: [[3], [4], [5], [6], [7], [8], [9], [10]],
  },
  {
    nums: [2, 7, 1, 8, 2, 8, 1, 8, 2, 8],
    k: 4,
    lo: [[-2, -1], [-2, -1], [-2, -1], [-2, -1, -1], [-2, -1, -1], [-2, -1, -1], [-2, -1, -1]],
    hi: [[7, 8], [7, 8], [8, 8], [8, 8], [8, 8], [8, 8], [8, 8]],
  },
  {
    nums: [0, -1, 0, 3, -1, 0, 3, 3, -1, 0, 2, 3],
    k: 5,
    lo: [[0, 1, 1], [0, 1, 1], [0, 0, 1, 1], [-3, 0, 1, 1, 0], [0, 1, 1, 1], [0, 0, 1, 1, 1], [-2, 0, 0, 1, 1, 1], [-2, 0, 0, 1, 1, 1]],
    hi: [[0, 3], [0, 3], [3, 3], [3, 3], [3, 3], [3, 3], [3, 3], [3, 3]],
  },
];

const isMaxHeap = (h: number[]) => h.every((v, i) => i === 0 || h[(i - 1) >> 1] >= v);
const isMinHeap = (h: number[]) => h.every((v, i) => i === 0 || h[(i - 1) >> 1] <= v);

const randomInput = (rng: ReturnType<typeof makeRng>) => {
  const n = 1 + rng.randrange(12);
  const range = [1, 3, 9, 50][rng.randrange(4)];
  const nums = Array.from({ length: n }, () => rng.randrange(2 * range + 1) - range);
  if (!rng.randrange(4)) nums.sort((a, b) => (rng.randrange(2) ? a - b : b - a));
  return { nums, k: 1 + rng.randrange(n) };
};

describe('sliding window median', () => {
  it('matches LeetCode examples 1 and 2', () => {
    expect(result(run('1, 3, -1, -3, 5, 3, 6, 7', '3'))).toEqual(['1.0', '-1.0', '-1.0', '3.0', '5.0', '6.0']);
    expect(result(run('1, 2, 3, 4, 2, 3, 1, 4, 2', '3'))).toEqual(['2.0', '3.0', '3.0', '3.0', '2.0', '3.0', '2.0']);
  });

  it('leaves the same heap lists as Python heapq, dead numbers included', () => {
    for (const { nums, k, lo, hi } of PYTHON) {
      const reads = medianSteps(slidingWindowMedian.run({ nums, k }));
      expect(reads.map((s) => s.vars.lo)).toEqual(lo.map((l) => `[${l.join(', ')}]`));
      expect(reads.map((s) => s.vars.hi)).toEqual(hi.map((l) => `[${l.join(', ')}]`));
    }
  });

  it('agrees with sorting every window on random arrays', () => {
    const rng = makeRng(480);
    for (let trial = 0; trial < 500; trial++) {
      const { nums, k } = randomInput(rng);
      expect(result(slidingWindowMedian.run({ nums, k }))).toEqual(reference(nums, k));
    }
  });

  it('keeps heap order, dead counts and live halves in step', () => {
    const rng = makeRng(13);
    for (let trial = 0; trial < 200; trial++) {
      const { nums, k } = randomInput(rng);
      for (const s of slidingWindowMedian.run({ nums, k })) {
        const v = viewOf(s);
        expect(isMaxHeap(v.lo.map((it) => it.value))).toBe(true);
        expect(isMinHeap(v.hi.map((it) => it.value))).toBe(true);
        const ids = [...v.lo, ...v.hi, ...(v.loose ? [v.loose] : [])].map((it) => it.id);
        expect(new Set(ids).size).toBe(ids.length);
        // Each struck-through number is in a heap, and dead counts exactly them, by value.
        const inHeaps = [...v.lo, ...v.hi];
        const struck = v.dead.map((id) => inHeaps.find((it) => it.id === id)!.value);
        const counted = v.pending.flatMap((p) => Array(p.count).fill(p.value));
        expect(struck.sort((a, b) => a - b)).toEqual(counted.sort((a, b) => a - b));
        expect(Math.max(v.lo.length, v.hi.length)).toBeLessThanOrEqual(2 ** v.rows - 1);
        expect(v.rows).toBeLessThanOrEqual(4);
        // Stacked, each tree gets only its own rows: it must still fit.
        expect(v.lo.length).toBeLessThanOrEqual(2 ** v.stackRows.lo - 1);
        expect(v.hi.length).toBeLessThanOrEqual(2 ** v.stackRows.hi - 1);
      }
      // When a median is read: live tops, and lo holds the smaller ceil(k/2) of the window.
      for (const s of medianSteps(slidingWindowMedian.run({ nums, k }))) {
        const v = viewOf(s);
        const live = (h: typeof v.lo) => h.filter((it) => !v.dead.includes(it.id)).map((it) => it.value);
        expect(v.dead).not.toContain(v.lo[0].id);
        if (k > 1) expect(v.dead).not.toContain(v.hi[0].id);
        expect(live(v.lo).length).toBe(k - (k >> 1));
        expect(live(v.hi).length).toBe(k >> 1);
        if (k > 1) expect(Math.max(...live(v.lo))).toBeLessThanOrEqual(Math.min(...live(v.hi)));
      }
    }
  });

  it('lets dead numbers wait deep in a heap until they reach the top', () => {
    const steps = run('1, 2, 3, 4, 5, 6, 7, 8, 9, 10', '3');
    expect(steps.some((s) => s.line === 30 && /dead numbers wait deeper in lo/.test(s.caption))).toBe(true);
    expect(viewOf(steps.at(-1)!).pending.length).toBeGreaterThan(1);
  });

  it('writes captions without gaps or double minus signs', () => {
    const rng = makeRng(5);
    for (let trial = 0; trial < 100; trial++) {
      const { nums, k } = randomInput(rng);
      for (const s of slidingWindowMedian.run({ nums, k })) expect(s.caption).not.toMatch(/undefined|NaN|--/);
    }
  });

  it('keeps the array to 12 numbers and k inside it', () => {
    expect(() => slidingWindowMedian.parse({ nums: Array(13).fill(1).join(', '), k: '2' })).toThrow(/Keep it to 12/);
    expect(() => slidingWindowMedian.parse({ nums: '1, 2', k: '3' })).toThrow(/from 1 to 2/);
    expect(() => slidingWindowMedian.parse({ nums: '1, 2', k: '0' })).toThrow(/from 1 to 2/);
  });
});
