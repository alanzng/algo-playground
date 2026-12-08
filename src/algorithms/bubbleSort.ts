import type { Algorithm, CellState, Step } from '../core/types';
import { parseNumberList } from '../core/parse';

export const bubbleSort: Algorithm<number[]> = {
  id: 'bubble-sort',
  name: 'Bubble Sort',
  category: 'Sorting',
  difficulty: 'Easy',
  complexity: { time: 'O(n²)', space: 'O(1)' },
  summary: 'Repeatedly swap neighbours that are out of order until nothing moves.',
  idea: [
    'Walk the array comparing each pair of neighbours, and swap them if they are in the wrong order.',
    'After each pass, the largest remaining number has "bubbled" to the end and is final.',
    'If a full pass makes no swaps, the array is already sorted, so stop early.',
  ],
  code: [
    'def bubble_sort(nums):',
    '    n = len(nums)',
    '    for i in range(n):',
    '        swapped = False',
    '        for j in range(n - 1 - i):',
    '            if nums[j] > nums[j + 1]:',
    '                nums[j], nums[j + 1] = nums[j + 1], nums[j]',
    '                swapped = True',
    '        if not swapped:',
    '            break',
    '    return nums',
  ],
  fields: [{ key: 'nums', label: 'Array', defaultValue: '5, 2, 9, 1, 6, 3, 8' }],
  parse: (raw) => parseNumberList(raw.nums),
  run: (input) => {
    const nums = [...input];
    const ids = nums.map((_, i) => i);
    const n = nums.length;
    const steps: Step[] = [];
    let sortedFrom = n; // indices >= sortedFrom are final

    const push = (line: number, caption: string, vars: Step['vars'], marks: Record<number, CellState> = {}, j?: number) => {
      const states: Record<number, CellState> = {};
      for (let x = sortedFrom; x < n; x++) states[x] = 'sorted';
      Object.assign(states, marks);
      steps.push({
        view: {
          kind: 'array',
          display: 'bars',
          values: [...nums],
          ids: [...ids],
          states,
          pointers: j === undefined ? [] : [{ label: 'j', index: j }, { label: 'j+1', index: j + 1 }],
        },
        line,
        caption,
        vars,
      });
    };

    push(2, `The array has n = ${n} numbers.`, { n });
    for (let i = 0; i < n; i++) {
      let swapped = false;
      push(4, `Pass ${i + 1}: walk the unsorted part and push its largest number to the end.`, { n, i, swapped });
      for (let j = 0; j < n - 1 - i; j++) {
        const cmp = { [j]: 'compare', [j + 1]: 'compare' } as Record<number, CellState>;
        if (nums[j] > nums[j + 1]) {
          push(6, `${nums[j]} > ${nums[j + 1]}: out of order.`, { n, i, j, swapped }, cmp, j);
          [nums[j], nums[j + 1]] = [nums[j + 1], nums[j]];
          [ids[j], ids[j + 1]] = [ids[j + 1], ids[j]];
          swapped = true;
          push(7, `Swap them, so ${nums[j + 1]} moves right.`, { n, i, j, swapped }, { [j]: 'swap', [j + 1]: 'swap' }, j);
        } else {
          push(6, `${nums[j]} ≤ ${nums[j + 1]}: already in order, so leave them.`, { n, i, j, swapped }, cmp, j);
        }
      }
      sortedFrom = n - 1 - i;
      if (!swapped) {
        sortedFrom = 0;
        push(10, 'No swaps in this pass, so the array is sorted. Stop early.', { n, i, swapped });
        break;
      }
      push(9, `End of pass ${i + 1}: ${nums[n - 1 - i]} is now in its final spot.`, { n, i, swapped });
    }
    sortedFrom = 0;
    push(11, `Sorted: [${nums.join(', ')}].`, { n });
    return steps;
  },
};
