import { describe, expect, it } from 'vitest';
import { algorithms } from './index';
import { binarySearch } from './binarySearch';
import { twoPointers } from './twoPointers';
import { slidingWindow } from './slidingWindow';
import { bubbleSort } from './bubbleSort';
import { insertionSort } from './insertionSort';
import { mergeSort } from './mergeSort';
import { quickSort } from './quickSort';
import { bfsGrid } from './bfsGrid';
import type { ArrayView, Step } from '../core/types';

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
        expect(s.line).toBeLessThanOrEqual(algo.code.length);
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

describe('input parsing', () => {
  it('rejects non-numbers with a friendly message', () => {
    expect(() => bubbleSort.parse({ nums: '1, two, 3' })).toThrow(/"two"/);
  });
});
