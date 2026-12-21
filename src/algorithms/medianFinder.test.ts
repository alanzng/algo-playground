import { describe, expect, it } from 'vitest';
import { medianFinder, parseStream, type StreamOp } from './medianFinder';
import { pyFloat } from './heapq';
import { makeRng } from '../core/random';
import type { MedianView, Step } from '../core/types';

const run = (calls: string) => medianFinder.run(medianFinder.parse({ calls }));
const viewOf = (s: Step) => s.view as MedianView;
const outputs = (steps: Step[]) => viewOf(steps[steps.length - 1]).tape.map((t) => t.out);

/** The definition, done slowly: sort everything and take the middle. */
function reference(ops: StreamOp[]) {
  const seen: number[] = [];
  return [
    'null',
    ...ops.map((op) => {
      if (op.name === 'add') {
        seen.push(op.num);
        return 'null';
      }
      const s = [...seen].sort((a, b) => a - b);
      const mid = s.length >> 1;
      return pyFloat(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
    }),
  ];
}

/**
 * lo and hi after each addNum, as real Python's heapq left them (lo negated),
 * and findMedian() after each.
 */
const PYTHON = [
  {
    seq: [5, 15, 1, 3, 8, 7, 9, 2, 6, 4, 10, 0],
    lo: [[-5], [-5], [-5, -1], [-3, -1], [-5, -1, -3], [-5, -1, -3], [-7, -5, -3, -1], [-5, -2, -3, -1], [-6, -5, -3, -1, -2], [-5, -3, -4, -1, -2], [-6, -3, -5, -1, -2, -4], [-5, -3, -4, -1, -2, 0]],
    hi: [[], [15], [15], [5, 15], [8, 15], [7, 15, 8], [8, 9, 15], [7, 8, 15, 9], [7, 8, 15, 9], [6, 7, 15, 9, 8], [7, 8, 10, 9, 15], [6, 8, 7, 9, 15, 10]],
    medians: ['5.0', '10.0', '5.0', '4.0', '5.0', '6.0', '7.0', '6.0', '6.0', '5.5', '6.0', '5.5'],
  },
  {
    seq: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    lo: [[-1], [-1], [-2, -1], [-2, -1], [-3, -1, -2], [-3, -1, -2], [-4, -3, -2, -1], [-4, -3, -2, -1], [-5, -4, -2, -1, -3], [-5, -4, -2, -1, -3], [-6, -4, -5, -1, -3, -2], [-6, -4, -5, -1, -3, -2]],
    hi: [[], [2], [3], [3, 4], [4, 5], [4, 5, 6], [5, 7, 6], [5, 7, 6, 8], [6, 7, 9, 8], [6, 7, 9, 8, 10], [7, 8, 9, 11, 10], [7, 8, 9, 11, 10, 12]],
    medians: ['1.0', '1.5', '2.0', '2.5', '3.0', '3.5', '4.0', '4.5', '5.0', '5.5', '6.0', '6.5'],
  },
  {
    seq: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
    lo: [[-12], [-11], [-11, -10], [-10, -9], [-10, -8, -9], [-9, -8, -7], [-9, -8, -7, -6], [-8, -6, -7, -5], [-8, -7, -4, -5, -6], [-7, -6, -4, -5, -3], [-7, -5, -6, -2, -3, -4], [-6, -5, -4, -2, -3, -1]],
    hi: [[], [12], [12], [11, 12], [11, 12], [10, 12, 11], [10, 12, 11], [9, 10, 11, 12], [9, 10, 11, 12], [8, 9, 11, 12, 10], [8, 9, 11, 12, 10], [7, 9, 8, 12, 10, 11]],
    medians: ['12.0', '11.5', '11.0', '10.5', '10.0', '9.5', '9.0', '8.5', '8.0', '7.5', '7.0', '6.5'],
  },
  {
    seq: [3, -1, 3, 0, -1, 3, 7, 0, -5, 3, 3, 2],
    lo: [[-3], [1], [-3, 1], [0, 1], [0, 1, 1], [0, 1, 1], [-3, 0, 1, 1], [0, 0, 1, 1], [0, 0, 1, 5, 1], [0, 0, 1, 5, 1], [-3, 0, 0, 5, 1, 1], [-2, 0, 0, 5, 1, 1]],
    hi: [[], [3], [3], [3, 3], [3, 3], [3, 3, 3], [3, 3, 7], [3, 3, 7, 3], [3, 3, 7, 3], [3, 3, 7, 3, 3], [3, 3, 7, 3, 3], [3, 3, 3, 3, 3, 7]],
    medians: ['3.0', '1.0', '3.0', '1.5', '0.0', '1.5', '3.0', '1.5', '0.0', '1.5', '3.0', '2.5'],
  },
];

const randomOps = (rng: ReturnType<typeof makeRng>, adds: number, range: number): StreamOp[] => {
  const ops: StreamOp[] = [];
  for (let i = 0; i < adds; i++) {
    ops.push({ name: 'add', num: rng.randrange(2 * range + 1) - range });
    if (rng.randrange(2)) ops.push({ name: 'median' });
  }
  return ops;
};

const isMaxHeap = (h: number[]) => h.every((v, i) => i === 0 || h[(i - 1) >> 1] >= v);
const isMinHeap = (h: number[]) => h.every((v, i) => i === 0 || h[(i - 1) >> 1] <= v);

describe('find median from data stream', () => {
  it('matches LeetCode example 1', () => {
    expect(outputs(run('1, 2, median, 3, median'))).toEqual(['null', 'null', 'null', '1.5', 'null', '2.0']);
  });

  it('leaves the same heap lists as Python heapq', () => {
    for (const { seq, lo, hi, medians } of PYTHON) {
      const calls = seq.map((n) => `${n}, median`).join(', ');
      const steps = run(calls);
      // The last step of each addNum is the one before its findMedian starts.
      const afterAdd = steps.filter((s, i) => {
        const next = steps[i + 1];
        return next && viewOf(next).tape[viewOf(next).current]?.label === 'findMedian()' && viewOf(s).current !== viewOf(next).current;
      });
      expect(afterAdd.map((s) => s.vars.lo)).toEqual(lo.map((l) => `[${l.join(', ')}]`));
      expect(afterAdd.map((s) => s.vars.hi)).toEqual(hi.map((l) => `[${l.join(', ')}]`));
      expect(outputs(steps).filter((o) => o !== 'null')).toEqual(medians);
    }
  });

  it('agrees with sorting on random streams', () => {
    const rng = makeRng(295);
    for (let trial = 0; trial < 300; trial++) {
      const ops = randomOps(rng, 1 + rng.randrange(12), 1 + rng.randrange(20));
      if (ops.at(-1)?.name !== 'median') ops.push({ name: 'median' });
      expect(outputs(medianFinder.run(ops))).toEqual(reference(ops));
    }
  });

  it('keeps both heaps in order, and the halves split and balanced after every call', () => {
    const rng = makeRng(7);
    for (let trial = 0; trial < 100; trial++) {
      const ops = randomOps(rng, 12, 6);
      for (const s of medianFinder.run(ops)) {
        const v = viewOf(s);
        const lo = v.lo.map((it) => it.value);
        const hi = v.hi.map((it) => it.value);
        expect(isMaxHeap(lo)).toBe(true);
        expect(isMinHeap(hi)).toBe(true);
        const ids = [...v.lo, ...v.hi, ...(v.loose ? [v.loose] : [])].map((it) => it.id);
        expect(new Set(ids).size).toBe(ids.length);
        // Each heap fits the rows the stage reserves.
        expect(Math.max(lo.length, hi.length)).toBeLessThanOrEqual(2 ** v.rows - 1);
        expect(v.rows).toBeLessThanOrEqual(3);
        // Once a call has returned, the two rules hold.
        const done = v.tape[Math.min(v.current, v.tape.length - 1)].out !== undefined;
        if (done && v.current > 0) {
          expect(lo.length - hi.length === 0 || lo.length - hi.length === 1).toBe(true);
          if (hi.length) expect(Math.max(...lo)).toBeLessThanOrEqual(Math.min(...hi));
          expect(v.loose).toBeUndefined();
        }
      }
    }
  });

  it('says when a new number is too big for lo, until it moves on', () => {
    const steps = run('1, 5, 9');
    expect(steps.some((s) => s.line === 9 && /bigger than hi's smallest, 5/.test(s.caption))).toBe(true);
  });

  it('shows negative numbers negated the way Python stores them', () => {
    const steps = run('-3, 0');
    expect(steps.some((s) => /stored as 3\b/.test(s.caption))).toBe(true);
    expect(steps.at(-1)!.vars).toMatchObject({ lo: '[3]', hi: '[0]' });
    // -0 in JavaScript, 0 in Python.
    expect(run('0').at(-1)!.vars.lo).toBe('[0]');
    expect(steps.every((s) => !s.caption.includes('--'))).toBe(true);
  });
});

describe('parseStream', () => {
  it('reads plain numbers and the word median', () => {
    expect(parseStream('5, 15 1\nmedian')).toEqual([
      { name: 'add', num: 5 },
      { name: 'add', num: 15 },
      { name: 'add', num: 1 },
      { name: 'median' },
    ]);
  });

  it("reads LeetCode's two input arrays", () => {
    const text = '["MedianFinder", "addNum", "addNum", "findMedian", "addNum", "findMedian"]\n[[], [1], [2], [], [3], []]';
    expect(parseStream(text)).toEqual(parseStream('1, 2, median, 3, median'));
  });

  it("reads lines from LeetCode's explanation", () => {
    const text = [
      'MedianFinder medianFinder = new MedianFinder();',
      'medianFinder.addNum(1);    // arr = [1]',
      'medianFinder.addNum(2);    // arr = [1, 2]',
      'medianFinder.findMedian(); // return 1.5 (i.e., (1 + 2) / 2)',
      'medianFinder.addNum(-3);',
    ].join('\n');
    expect(parseStream(text)).toEqual(parseStream('1, 2, median, -3'));
  });

  it('rejects bad input with a reason', () => {
    expect(() => parseStream('')).toThrow(/empty/);
    expect(() => parseStream('median, 1')).toThrow(/before the first median/);
    expect(() => parseStream('1000')).toThrow(/-999 to 999/);
    expect(() => parseStream(Array.from({ length: 13 }, (_, i) => i).join(', '))).toThrow(/Keep it to 12/);
    expect(() => parseStream('add 1 2')).toThrow(/one whole number/);
    expect(() => parseStream('pop')).toThrow(/Can't read "pop"/);
    expect(() => parseStream('["MedianFinder","addNum"] [[]]')).toThrow(/argument lists/);
    expect(() => parseStream('["MedianFinder","sum"] [[],[]]')).toThrow(/Unknown call "sum"/);
  });
});
