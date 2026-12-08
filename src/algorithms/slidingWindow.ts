import type { Algorithm, CellState, Step } from '../core/types';
import { InputError, parseInteger, parseNumberList } from '../core/parse';

interface Input {
  nums: number[];
  k: number;
}

export const slidingWindow: Algorithm<Input> = {
  id: 'sliding-window',
  name: 'Max Sum Subarray (Sliding Window)',
  category: 'Arrays',
  difficulty: 'Easy',
  complexity: { time: 'O(n)', space: 'O(1)' },
  summary: 'Find the largest sum of any k consecutive numbers.',
  idea: [
    'Adding up every window from scratch costs O(n·k).',
    'Instead, slide the window one step: add the number that enters, subtract the one that leaves.',
    'Keep the best sum seen so far.',
  ],
  code: [
    'def max_sum_window(nums, k):',
    '    window = sum(nums[:k])',
    '    best = window',
    '    for right in range(k, len(nums)):',
    '        window += nums[right] - nums[right - k]',
    '        best = max(best, window)',
    '    return best',
  ],
  fields: [
    { key: 'nums', label: 'Array', defaultValue: '2, 1, 5, 1, 3, 2, 7, 1, 4' },
    { key: 'k', label: 'Window size k', defaultValue: '3' },
  ],
  legend: { active: 'Entering', compare: 'Leaving', found: 'Best window' },
  parse: (raw) => {
    const nums = parseNumberList(raw.nums);
    const k = parseInteger(raw.k, 'k', 'Window size');
    if (k < 1 || k > nums.length) throw new InputError(`Window size must be between 1 and ${nums.length} (the array length).`, 'k');
    return { nums, k };
  },
  run: ({ nums, k }) => {
    const steps: Step[] = [];

    const push = (
      line: number,
      caption: string,
      start: number,
      vars: Step['vars'],
      marks: Record<number, CellState> = {},
    ) => {
      const states: Record<number, CellState> = {};
      for (let i = start; i < start + k; i++) states[i] = 'window';
      Object.assign(states, marks);
      steps.push({
        view: {
          kind: 'array',
          display: 'cells',
          values: nums,
          states,
          pointers: [
            { label: 'start', index: start },
            { label: 'right', index: start + k - 1 },
          ],
        },
        line,
        caption,
        vars: { k, ...vars },
      });
    };

    let window = nums.slice(0, k).reduce((a, b) => a + b, 0);
    push(2, `Add up the first ${k} numbers: window = ${window}.`, 0, { window });
    let best = window;
    let bestStart = 0;
    push(3, `That is the best so far: best = ${best}.`, 0, { window, best });

    for (let right = k; right < nums.length; right++) {
      const start = right - k + 1;
      const leaving = nums[right - k];
      const entering = nums[right];
      push(
        4,
        `Slide right. ${entering} enters the window and ${leaving} leaves.`,
        start,
        { right, window, best },
        { [right]: 'active', [right - k]: 'compare' },
      );
      window += entering - leaving;
      push(5, `window = window + ${entering} − ${leaving} = ${window}. No need to re-add the middle.`, start, {
        right,
        window,
        best,
      });
      if (window > best) {
        best = window;
        bestStart = start;
        push(6, `${window} beats the old best, so best = ${best}.`, start, { right, window, best }, {});
      } else {
        push(6, `${window} does not beat best (${best}), so keep it.`, start, { right, window, best });
      }
    }

    const found: Record<number, CellState> = {};
    for (let i = bestStart; i < bestStart + k; i++) found[i] = 'found';
    push(7, `Done. The best window starts at index ${bestStart} and sums to ${best}.`, bestStart, { best }, found);
    return steps;
  },
};
