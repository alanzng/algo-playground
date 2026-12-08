import type { Algorithm, CellState, Step } from '../core/types';
import { parseInteger, parseNumberList } from '../core/parse';

interface Input {
  nums: number[];
  target: number;
}

export const twoPointers: Algorithm<Input> = {
  id: 'two-pointers',
  name: 'Two Sum (Two Pointers)',
  category: 'Arrays',
  difficulty: 'Easy',
  complexity: { time: 'O(n)', space: 'O(1)' },
  summary: 'In a sorted array, find two numbers that add up to a target.',
  idea: [
    'Put one pointer at the smallest number and one at the largest.',
    'Sum too small? Only moving left forward can make it bigger.',
    'Sum too big? Only moving right back can make it smaller.',
    'Each move rules out one number for good, so it takes at most n steps.',
  ],
  code: [
    'def two_sum_sorted(nums, target):',
    '    left, right = 0, len(nums) - 1',
    '    while left < right:',
    '        total = nums[left] + nums[right]',
    '        if total == target:',
    '            return [left, right]',
    '        elif total < target:',
    '            left += 1',
    '        else:',
    '            right -= 1',
    '    return []',
  ],
  fields: [
    { key: 'nums', label: 'Array', defaultValue: '1, 3, 4, 6, 8, 11, 14, 17', hint: 'Sorted for you' },
    { key: 'target', label: 'Target', defaultValue: '18' },
  ],
  parse: (raw) => ({
    nums: parseNumberList(raw.nums).sort((a, b) => a - b),
    target: parseInteger(raw.target, 'target', 'Target'),
  }),
  run: ({ nums, target }) => {
    const steps: Step[] = [];
    const n = nums.length;

    const push = (line: number, caption: string, left: number, right: number, pairState?: CellState) => {
      const states: Record<number, CellState> = {};
      for (let i = 0; i < n; i++) if (i < left || i > right) states[i] = 'dim';
      if (pairState && left < right) {
        states[left] = pairState;
        states[right] = pairState;
      }
      const pointers = [];
      if (left < n) pointers.push({ label: 'left', index: left });
      if (right >= 0) pointers.push({ label: 'right', index: right });
      steps.push({
        view: { kind: 'array', display: 'cells', values: nums, states, pointers },
        line,
        caption,
        vars: {
          target,
          left,
          right,
          ...(left < right ? { total: nums[left] + nums[right] } : {}),
        },
      });
    };

    let left = 0;
    let right = n - 1;
    push(2, `Start at both ends: left = 0, right = ${right}.`, left, right);

    while (true) {
      if (left >= right) {
        push(3, 'The pointers have met, so every pair has been ruled out.', left, right);
        push(11, `No two numbers add up to ${target}. Return [].`, left, right);
        return steps;
      }
      push(3, 'left < right, so there are still pairs to check.', left, right);
      const total = nums[left] + nums[right];
      push(4, `total = ${nums[left]} + ${nums[right]} = ${total}.`, left, right, 'compare');
      if (total === target) {
        push(5, `${total} equals the target ${target}.`, left, right, 'found');
        push(6, `Return [${left}, ${right}].`, left, right, 'found');
        return steps;
      }
      if (total < target) {
        push(7, `${total} < ${target}. The sum must grow, and only moving left can do that.`, left, right, 'compare');
        left++;
        push(8, `Move left forward to index ${left}.`, left, right);
      } else {
        push(9, `${total} > ${target}. The sum must shrink, and only moving right can do that.`, left, right, 'compare');
        right--;
        push(10, `Move right back to index ${right}.`, left, right);
      }
    }
  },
};
