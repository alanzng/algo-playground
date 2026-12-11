import { describe, expect, it } from 'vitest';
import { algorithms } from './index';
import { codeFor } from '../core/code';
import { binarySearch } from './binarySearch';
import { twoPointers } from './twoPointers';
import { slidingWindow } from './slidingWindow';
import { bubbleSort } from './bubbleSort';
import { insertionSort } from './insertionSort';
import { mergeSort } from './mergeSort';
import { quickSort } from './quickSort';
import { bfsGrid } from './bfsGrid';
import { dfsIslands } from './dfsIslands';
import { houseRobber } from './houseRobber';
import { lcs } from './lcs';
import { birthdayParadox } from './birthdayParadox';
import type { ArrayView, SlotsView, Step } from '../core/types';

const defaults = (fields: { key: string; defaultValue: string }[]) =>
  Object.fromEntries(fields.map((f) => [f.key, f.defaultValue]));

const last = (steps: Step[]) => steps[steps.length - 1];
const arrayOf = (step: Step) => (step.view as ArrayView).values;

describe('every algorithm', () => {
  for (const algo of algorithms) {
    it(`${algo.id}: runs on its default input with valid steps`, () => {
      const steps = algo.run(algo.parse(defaults(algo.fields)));
      expect(steps.length).toBeGreaterThan(2);
      for (const s of steps) {
        expect(s.line).toBeGreaterThanOrEqual(1);
        expect(s.line).toBeLessThanOrEqual(codeFor(algo, s).length);
        expect(s.caption.length).toBeGreaterThan(0);
      }
    });
  }
});

describe('binary search', () => {
  const run = (nums: string, target: string) => binarySearch.run(binarySearch.parse({ nums, target }));
  it('finds a present target', () => {
    const s = last(run('1, 3, 5, 7, 9', '7'));
    expect(s.line).toBe(6);
    expect(s.vars.mid).toBe(3);
  });
  it('returns -1 when missing', () => {
    expect(last(run('1, 3, 5, 7, 9', '4')).line).toBe(11);
  });
  it('sorts unsorted input', () => {
    expect(arrayOf(run('9, 1, 5', '5')[0])).toEqual([1, 5, 9]);
  });
});

describe('two pointers', () => {
  const run = (nums: string, target: string) => twoPointers.run(twoPointers.parse({ nums, target }));
  it('finds a pair', () => {
    const s = last(run('1, 2, 4, 7, 11', '9'));
    expect(s.line).toBe(6);
    expect([s.vars.left, s.vars.right]).toEqual([1, 3]);
  });
  it('reports no pair', () => {
    expect(last(run('1, 2, 4', '100')).line).toBe(11);
  });
});

describe('sliding window', () => {
  it('finds the max sum', () => {
    const s = last(slidingWindow.run(slidingWindow.parse({ nums: '2, 1, 5, 1, 3, 2', k: '3' })));
    expect(s.vars.best).toBe(9);
  });
  it('rejects k larger than the array', () => {
    expect(() => slidingWindow.parse({ nums: '1, 2', k: '3' })).toThrow();
  });
});

describe('sorting', () => {
  const cases = ['5, 2, 9, 1, 6', '1, 2, 3', '3, 3, 1', '-4, 10, 0, -4, 7', '42', '9, 8, 7, 6, 5, 4, 3, 2, 1', '2, 2, 2, 2'];
  for (const algo of [bubbleSort, insertionSort, mergeSort, quickSort]) {
    for (const nums of cases) {
      it(`${algo.id} sorts [${nums}]`, () => {
        const input = algo.parse({ nums });
        expect(arrayOf(last(algo.run(input)))).toEqual([...input].sort((a, b) => a - b));
      });
    }
  }
});

describe('merge sort', () => {
  it('keeps every element on screen while merging (display is a permutation)', () => {
    const input = mergeSort.parse({ nums: '6, 3, 8, 1, 7, 2' });
    for (const step of mergeSort.run(input)) {
      expect([...arrayOf(step)].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
    }
  });
});

describe('quick sort', () => {
  it('marks every index as final by the end', () => {
    const steps = quickSort.run(quickSort.parse({ nums: '5, 8, 2, 9, 1' }));
    const states = (last(steps).view as ArrayView).states;
    expect(Object.values(states).filter((s) => s === 'sorted')).toHaveLength(5);
  });
});

describe('bfs grid', () => {
  const run = (grid: string) => bfsGrid.run(bfsGrid.parse({ grid }));
  it('finds the shortest distance', () => {
    expect(last(run('S . .\n# # .\nE . .')).vars.answer).toBe(6);
  });
  it('reports no path', () => {
    expect(last(run('S #\n# E')).line).toBe(12);
  });
  it('rejects a grid without E', () => {
    expect(() => bfsGrid.parse({ grid: 'S . .' })).toThrow(/E/);
  });
});

describe('dfs islands', () => {
  const count = (grid: string) => last(dfsIslands.run(dfsIslands.parse({ grid }))).vars.answer;
  it('counts the default grid', () => {
    expect(count(dfsIslands.fields[0].defaultValue)).toBe(4);
  });
  it('treats diagonal neighbours as separate islands', () => {
    expect(count('1 0\n0 1')).toBe(2);
  });
  it('handles all water and one big island', () => {
    expect(count('0 0\n0 0')).toBe(0);
    expect(count('1 1 1\n1 0 1\n1 1 1')).toBe(1);
  });
  it('rejects other characters', () => {
    expect(() => dfsIslands.parse({ grid: '1 2' })).toThrow(/Unknown/);
  });
});

describe('house robber', () => {
  const best = (nums: string) => last(houseRobber.run(houseRobber.parse({ nums }))).vars.answer;
  it.each([
    ['2, 7, 9, 3, 1, 5', 16],
    ['1, 2, 3, 1', 4],
    ['2, 1, 1, 2', 4],
    ['5', 5],
    ['0, 0', 0],
  ])('rob [%s] = %i', (nums, want) => {
    expect(best(nums)).toBe(want);
  });
  it('rejects negative money', () => {
    expect(() => houseRobber.parse({ nums: '1, -2' })).toThrow(/negative/);
  });
});

describe('longest common subsequence', () => {
  const run = (a: string, b: string) => last(lcs.run(lcs.parse({ a, b }))).vars;
  it.each([
    ['ABCBDA', 'BDCABA', 4],
    ['abcde', 'ace', 3],
    ['abc', 'def', 0],
    ['same', 'same', 4],
  ])('lcs(%s, %s) = %i', (a, b, want) => {
    const v = run(a, b);
    expect(v.answer).toBe(want);
    expect(String(v.lcs).replace('(none)', '')).toHaveLength(want);
  });
  it('traced letters are a subsequence of both words', () => {
    const isSub = (sub: string, w: string) => {
      let i = 0;
      for (const ch of w) if (ch === sub[i]) i++;
      return i === sub.length;
    };
    const v = run('ABCBDA', 'BDCABA');
    expect(isSub(String(v.lcs), 'ABCBDA') && isSub(String(v.lcs), 'BDCABA')).toBe(true);
  });
});

describe('input parsing', () => {
  it('rejects non-numbers with a friendly message', () => {
    expect(() => bubbleSort.parse({ nums: '1, two, 3' })).toThrow(/"two"/);
  });
});

describe('birthday paradox', () => {
  const run = (slots: string, seed: string) => birthdayParadox.run(birthdayParadox.parse({ slots, seed }));
  const view = (s: Step) => s.view as SlotsView;
  const presets = birthdayParadox.presets!;

  it('same seed gives the same steps; a different seed gives a different run', () => {
    expect(run('365', '7')).toEqual(run('365', '7'));
    expect(run('365', '7')).not.toEqual(run('365', '8'));
  });

  it('ends on a real match', () => {
    const end = last(run('365', '7'));
    expect(end.line).toBe(7);
    const found = Object.entries(view(end).states)
      .filter(([, s]) => s === 'found')
      .map(([k]) => Number(k));
    expect(found).toHaveLength(1);
    expect(view(end).occupied).toContain(found[0]);
  });

  it('P(match so far) matches the closed form at every step', () => {
    for (const seed of ['7', '3']) {
      for (const s of run('365', seed)) {
        const v = view(s);
        const k = s.line === 5 ? v.marker - 1 : v.marker; // a fresh draw is not checked yet
        expect(s.vars['P(match so far)']).toBe(`${(v.curve[k].p * 100).toFixed(1)}%`);
      }
    }
  });

  it('has four presets, the first being the default birthdays', () => {
    expect(presets.map((p) => p.values.slots)).toEqual(['365', '1000', '10000', '65536']);
    expect(presets[0].values).toEqual({ slots: '365', seed: birthdayParadox.fields.find((f) => f.key === 'seed')!.defaultValue });
  });

  it('each preset collides within ±25% of its 50% point', () => {
    for (const p of presets) {
      const v = view(last(birthdayParadox.run(birthdayParadox.parse(p.values))));
      expect(Math.abs(v.marker - v.halfPoint)).toBeLessThanOrEqual(Math.ceil(v.halfPoint * 0.25));
    }
  });

  it('large spaces use one step per person', () => {
    const steps = run('65536', presets[3].values.seed);
    expect(steps.length).toBeLessThan(view(last(steps)).marker + 5);
  });

  it('small spaces show draw, check and add for each person', () => {
    const steps = run('365', '7');
    expect(steps.length).toBeGreaterThan(view(last(steps)).marker * 3 - 3);
    expect(steps.slice(1, 4).map((s) => s.line)).toEqual([5, 6, 9]);
  });

  it('uses the calendar layout only for 365 slots', () => {
    expect(view(run('365', '1')[0]).layout).toBe('calendar');
    expect(view(run('1000', '1')[0]).layout).toBe('grid');
  });

  it('works for a tiny space', () => {
    const v = view(last(run('2', '1')));
    expect(v.marker).toBeLessThanOrEqual(3);
    expect(v.marker).toBeGreaterThanOrEqual(2);
  });

  it('curve always reaches past the last person, even in a late run', () => {
    for (let seed = 0; seed < 40; seed++) {
      const v = view(last(run('365', String(seed))));
      expect(v.curve.length).toBeGreaterThan(v.marker);
      expect(v.curve.length).toBeGreaterThanOrEqual(58); // at least to the 99% point (57)
    }
  });

  it('names the shared slot in the match caption', () => {
    const steps = run('10000', presets[2].values.seed);
    const match = steps[steps.length - 2];
    expect(match.caption).toMatch(/PIN \d{4}/);
  });

  it('says when the chance passes 50%', () => {
    const steps = run('365', presets[0].values.seed);
    const crossing = steps.find((s) => s.line !== 5 && view(s).marker === 23);
    expect(crossing?.caption).toMatch(/50%/);
  });

  it('view.checked is marker − 1 only on a fresh draw, so the curve agrees with the caption', () => {
    for (const [slots, seed] of [['365', '6'], ['65536', '19']])
      for (const s of run(slots, seed)) expect(view(s).checked).toBe(s.line === 5 ? view(s).marker - 1 : view(s).marker);
  });

  it('describes a late match honestly', () => {
    const late = last(run('365', '72'));
    expect(view(late).marker).toBeGreaterThan(40);
    expect(late.caption).not.toMatch(/a little past/);
    expect(late.caption).toMatch(/late/i);
    const near = last(run('365', '6')); // matches at 24
    expect(near.caption).not.toMatch(/late/i);
  });

  it('every caption starts with a capital letter', () => {
    for (const slots of ['365', '1000', '10000', '65536', '50'])
      for (const s of run(slots, '3')) expect(s.caption[0]).toBe(s.caption[0].toUpperCase());
  });

  it('rejects seeds too big to be exact, so huge seeds never collapse onto seed 0', () => {
    for (const seed of ['1e30', String(2 ** 53), '-9007199254740993'])
      expect(() => birthdayParadox.parse({ slots: '365', seed })).toThrow(expect.objectContaining({ field: 'seed' }));
    expect(birthdayParadox.parse({ slots: '365', seed: '9007199254740991' }).seed).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('accepts thousands separators only in the right places, for both fields', () => {
    for (const slots of ['6,5536', '1 0 0 0', '65,53,6', ',365'])
      expect(() => birthdayParadox.parse({ slots, seed: '1' })).toThrow(expect.objectContaining({ field: 'slots' }));
    expect(birthdayParadox.parse({ slots: '365', seed: '1,000' }).seed).toBe(1000);
    expect(birthdayParadox.parse({ slots: '365', seed: '-1_000' }).seed).toBe(-1000);
    expect(birthdayParadox.parse({ slots: '10_000', seed: '1' }).slots).toBe(10000);
  });

  it('lets the seed field take a minus sign on phone keyboards', () => {
    expect(birthdayParadox.fields.find((f) => f.key === 'seed')!.inputMode).toBe('text');
  });

  it('accepts "65,536" and "65 536"', () => {
    expect(birthdayParadox.parse({ slots: '65,536', seed: '1' }).slots).toBe(65536);
    expect(birthdayParadox.parse({ slots: '65 536', seed: '1' }).slots).toBe(65536);
  });

  it('rejects bad slots and seeds with the field named', () => {
    for (const slots of ['1', '65537', '3.5', 'abc', ''])
      expect(() => birthdayParadox.parse({ slots, seed: '1' })).toThrow(expect.objectContaining({ field: 'slots' }));
    expect(() => birthdayParadox.parse({ slots: '365', seed: 'x' })).toThrow(expect.objectContaining({ field: 'seed' }));
  });
});
