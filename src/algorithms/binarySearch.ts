import type { Algorithm, CellState, Step } from '../core/types';
import { parseInteger, parseNumberList } from '../core/parse';

interface Input {
  nums: number[];
  target: number;
}

export const binarySearch: Algorithm<Input> = {
  id: 'binary-search',
  name: 'Binary Search',
  category: 'Searching',
  difficulty: 'Easy',
  complexity: { time: 'O(log n)', space: 'O(1)' },
  summary: 'Find a target in a sorted array by halving the search space each step.',
  idea: [
    'The array is sorted, so one comparison with the middle tells you which half the target must be in.',
    'Throw the other half away. Each step cuts the remaining work in half.',
    'Stop when you hit the target, or when lo passes hi (nothing left to search).',
  ],
  code: [
    'def binary_search(nums, target):',
    '    lo, hi = 0, len(nums) - 1',
    '    while lo <= hi:',
    '        mid = (lo + hi) // 2',
    '        if nums[mid] == target:',
    '            return mid',
    '        elif nums[mid] < target:',
    '            lo = mid + 1',
    '        else:',
    '            hi = mid - 1',
    '    return -1',
  ],
  fields: [
    { key: 'nums', label: 'Array', defaultValue: '2, 5, 8, 12, 16, 23, 38, 56, 72, 91', hint: 'Sorted for you' },
    { key: 'target', label: 'Target', defaultValue: '23' },
  ],
  parse: (raw) => ({
    nums: parseNumberList(raw.nums).sort((a, b) => a - b),
    target: parseInteger(raw.target, 'target', 'Target'),
  }),
  run: ({ nums, target }) => {
    const steps: Step[] = [];
    const n = nums.length;

    const push = (
      line: number,
      caption: string,
      lo: number,
      hi: number,
      extra: { mid?: number; state?: CellState } = {},
    ) => {
      const states: Record<number, CellState> = {};
      for (let i = 0; i < n; i++) if (i < lo || i > hi) states[i] = 'dim';
      if (extra.mid !== undefined) states[extra.mid] = extra.state ?? 'compare';
      const pointers = [
        ...(lo < n ? [{ label: 'lo', index: lo }] : []),
        ...(hi >= 0 ? [{ label: 'hi', index: hi }] : []),
        ...(extra.mid !== undefined ? [{ label: 'mid', index: extra.mid }] : []),
      ];
      steps.push({
        view: { kind: 'array', display: 'cells', values: nums, states, pointers },
        line,
        caption,
        vars: { target, lo, hi, ...(extra.mid !== undefined ? { mid: extra.mid, 'nums[mid]': nums[extra.mid] } : {}) },
      });
    };

    let lo = 0;
    let hi = n - 1;
    push(2, `Start with the whole array as the search space: lo = 0, hi = ${hi}.`, lo, hi);

    while (true) {
      if (lo > hi) {
        push(3, `lo (${lo}) is past hi (${hi}), so there is nothing left to search.`, lo, hi);
        push(11, `${target} is not in the array. Return -1.`, lo, hi);
        return steps;
      }
      push(3, `lo ≤ hi, so there are still ${hi - lo + 1} candidate(s) left.`, lo, hi);
      const mid = Math.floor((lo + hi) / 2);
      push(4, `Pick the middle: mid = (${lo} + ${hi}) // 2 = ${mid}.`, lo, hi, { mid });
      if (nums[mid] === target) {
        push(5, `nums[${mid}] is ${nums[mid]}, which equals the target.`, lo, hi, { mid, state: 'found' });
        push(6, `Found ${target} at index ${mid}.`, lo, hi, { mid, state: 'found' });
        return steps;
      }
      if (nums[mid] < target) {
        push(7, `${nums[mid]} < ${target}. Everything at or left of mid is too small.`, lo, hi, { mid });
        lo = mid + 1;
        push(8, `Discard the left half: lo = ${lo}.`, lo, hi);
      } else {
        push(9, `${nums[mid]} > ${target}. Everything at or right of mid is too big.`, lo, hi, { mid });
        hi = mid - 1;
        push(10, `Discard the right half: hi = ${hi}.`, lo, hi);
      }
    }
  },
};
