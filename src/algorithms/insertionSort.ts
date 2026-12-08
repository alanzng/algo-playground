import type { Algorithm, CellState, Step } from '../core/types';
import { parseNumberList } from '../core/parse';

export const insertionSort: Algorithm<number[]> = {
  id: 'insertion-sort',
  name: 'Insertion Sort',
  category: 'Sorting',
  difficulty: 'Easy',
  complexity: { time: 'O(n²)', space: 'O(1)' },
  summary: 'Grow a sorted prefix by inserting one new number at a time, like sorting cards in your hand.',
  idea: [
    'Everything to the left of i is already sorted.',
    'Pick up nums[i] (the key) and shift bigger numbers one slot right to open a gap.',
    'Drop the key into the gap. The sorted part is now one longer.',
    'Fast on nearly sorted input: each key only moves a little.',
  ],
  code: [
    'def insertion_sort(nums):',
    '    for i in range(1, len(nums)):',
    '        key = nums[i]',
    '        j = i - 1',
    '        while j >= 0 and nums[j] > key:',
    '            nums[j + 1] = nums[j]',
    '            j -= 1',
    '        nums[j + 1] = key',
    '    return nums',
  ],
  fields: [{ key: 'nums', label: 'Array', defaultValue: '7, 3, 5, 1, 8, 2, 6' }],
  // The sorted prefix still shifts as later keys are inserted, so it is not "final".
  legend: { sorted: 'Sorted so far' },
  parse: (raw) => parseNumberList(raw.nums),
  run: (input) => {
    // The display keeps the key in the gap (position j + 1) so you can watch it
    // travel left; this is the same array the code produces once the key lands.
    const nums = [...input];
    const ids = nums.map((_, i) => i);
    const n = nums.length;
    const steps: Step[] = [];

    const push = (
      line: number,
      caption: string,
      sortedUpTo: number,
      vars: Step['vars'],
      marks: Record<number, CellState> = {},
      pointers: { label: string; index: number }[] = [],
    ) => {
      const states: Record<number, CellState> = {};
      for (let x = 0; x <= sortedUpTo; x++) states[x] = 'sorted';
      Object.assign(states, marks);
      steps.push({
        view: { kind: 'array', display: 'bars', values: [...nums], ids: [...ids], states, pointers },
        line,
        caption,
        vars,
      });
    };

    push(1, 'A single number is sorted on its own, so the sorted part starts as just index 0.', 0, {});
    for (let i = 1; i < n; i++) {
      const key = nums[i];
      push(3, `Pick up key = nums[${i}] = ${key}.`, i - 1, { i, key }, { [i]: 'active' }, [{ label: 'i', index: i }]);
      let j = i - 1;
      let gap = i;
      push(4, `Start comparing with its left neighbour, j = ${j}.`, i - 1, { i, key, j }, { [gap]: 'active' }, [
        { label: 'j', index: j },
      ]);
      while (j >= 0 && nums[j] > key) {
        push(5, `${nums[j]} > ${key}, so ${nums[j]} must move right.`, i, { i, key, j }, { [gap]: 'active', [j]: 'compare' }, [
          { label: 'j', index: j },
        ]);
        // shift nums[j] into the gap; the gap (holding key) moves to j
        [nums[j], nums[gap]] = [nums[gap], nums[j]];
        [ids[j], ids[gap]] = [ids[gap], ids[j]];
        gap = j;
        push(6, `Shift ${nums[j + 1]} one slot right. The gap moves to index ${j}.`, i, { i, key, j }, {
          [gap]: 'active',
          [j + 1]: 'swap',
        });
        j--;
        push(7, `j = ${j}.`, i, { i, key, j }, { [gap]: 'active' }, j >= 0 ? [{ label: 'j', index: j }] : []);
      }
      if (j >= 0) {
        push(5, `${nums[j]} ≤ ${key}, so stop shifting.`, i, { i, key, j }, { [gap]: 'active', [j]: 'compare' }, [
          { label: 'j', index: j },
        ]);
      } else {
        push(5, 'j < 0: the key is the smallest so far, so it goes first.', i, { i, key, j }, { [gap]: 'active' });
      }
      push(8, `Drop ${key} into index ${j + 1}. The first ${i + 1} numbers are now sorted.`, i, { i, key, j }, {
        [gap]: 'found',
      });
    }
    push(9, `Sorted: [${nums.join(', ')}].`, n - 1, {});
    return steps;
  },
};
