import type { Algorithm, CellState, Pointer, Step } from '../core/types';
import { parseNumberList } from '../core/parse';

export const quickSort: Algorithm<number[]> = {
  id: 'quick-sort',
  name: 'Quick Sort',
  category: 'Sorting',
  difficulty: 'Medium',
  complexity: { time: 'O(n log n) avg, O(n²) worst', space: 'O(log n)' },
  summary: 'Pick a pivot, move smaller numbers to its left, then sort each side.',
  idea: [
    'Choose a pivot. Here it is the last number in the range (Lomuto partition).',
    'Walk the range with j. Whenever nums[j] is smaller than the pivot, swap it into the "smaller" zone, which grows with i.',
    'Finally swap the pivot to position i. Everything left of it is smaller, so the pivot is in its final spot.',
    'Repeat on the left and right sides. Worst case O(n²) happens when the pivot is always the smallest or largest, e.g. already-sorted input.',
  ],
  code: [
    'def quick_sort(nums, lo, hi):',
    '    if lo >= hi:',
    '        return',
    '    p = partition(nums, lo, hi)',
    '    quick_sort(nums, lo, p - 1)',
    '    quick_sort(nums, p + 1, hi)',
    '',
    'def partition(nums, lo, hi):',
    '    pivot = nums[hi]',
    '    i = lo',
    '    for j in range(lo, hi):',
    '        if nums[j] < pivot:',
    '            nums[i], nums[j] = nums[j], nums[i]',
    '            i += 1',
    '    nums[i], nums[hi] = nums[hi], nums[i]',
    '    return i',
  ],
  fields: [{ key: 'nums', label: 'Array', defaultValue: '5, 8, 2, 9, 1, 6, 3, 7, 4' }],
  legend: {
    active: 'Pivot',
    window: 'Smaller than pivot',
    compare: 'Checking',
    swap: 'Just swapped',
    sorted: 'Final spot',
  },
  parse: (raw) => parseNumberList(raw.nums),
  run: (input) => {
    const nums = [...input];
    const ids = nums.map((_, i) => i);
    const n = nums.length;
    const steps: Step[] = [];
    const final = new Set<number>(); // indices whose value is in its final spot

    const push = (
      line: number,
      caption: string,
      vars: Step['vars'],
      marks: Record<number, CellState> = {},
      pointers: Pointer[] = [],
    ) => {
      const states: Record<number, CellState> = {};
      for (const x of final) states[x] = 'sorted';
      Object.assign(states, marks);
      steps.push({
        view: { kind: 'array', display: 'bars', values: [...nums], ids: [...ids], states, pointers },
        line,
        caption,
        vars,
      });
    };

    const swap = (a: number, b: number) => {
      [nums[a], nums[b]] = [nums[b], nums[a]];
      [ids[a], ids[b]] = [ids[b], ids[a]];
    };
    const fmtRange = (lo: number, hi: number) => `[${lo}..${hi}]`;

    const partition = (lo: number, hi: number): number => {
      const pivot = nums[hi];
      // Marks for the current picture: smaller zone [lo, i), pivot at hi.
      const zone = (i: number, extra: Record<number, CellState> = {}) => {
        const m: Record<number, CellState> = {};
        for (let x = lo; x < i; x++) m[x] = 'window';
        m[hi] = 'active';
        return { ...m, ...extra };
      };
      const ptrs = (i: number, j?: number): Pointer[] => [
        { label: 'i', index: i },
        ...(j !== undefined ? [{ label: 'j', index: j }] : []),
      ];

      push(9, `The pivot is the last number in ${fmtRange(lo, hi)}: ${pivot}.`, { range: fmtRange(lo, hi), pivot }, zone(lo));
      let i = lo;
      push(10, `i = ${lo}. Everything left of i will be smaller than ${pivot}. That zone starts empty.`, { range: fmtRange(lo, hi), pivot, i }, zone(i), ptrs(i));

      for (let j = lo; j < hi; j++) {
        const vars = { range: fmtRange(lo, hi), pivot, i, j };
        if (nums[j] < pivot) {
          push(12, `${nums[j]} < ${pivot}, so it belongs in the smaller zone.`, vars, zone(i, { [j]: 'compare' }), ptrs(i, j));
          if (i !== j) {
            swap(i, j);
            push(13, `Swap it to position i = ${i}.`, vars, zone(i, { [i]: 'swap', [j]: 'swap' }), ptrs(i, j));
          } else {
            push(13, `It is already at position i = ${i}, so the swap does nothing.`, vars, zone(i, { [i]: 'swap' }), ptrs(i, j));
          }
          i++;
          push(14, `Grow the smaller zone: i = ${i}.`, { ...vars, i }, zone(i), ptrs(i, j));
        } else {
          push(12, `${nums[j]} ≥ ${pivot}, so leave it where it is.`, vars, zone(i, { [j]: 'compare' }), ptrs(i, j));
        }
      }

      if (i !== hi) {
        swap(i, hi);
        push(15, `Swap the pivot ${pivot} into position i = ${i}, right after the smaller zone.`, { range: fmtRange(lo, hi), pivot, i }, {
          ...zone(i, {}),
          [hi]: 'swap',
          [i]: 'active',
        }, ptrs(i));
      } else {
        push(15, `The pivot ${pivot} is already at position i = ${i}.`, { range: fmtRange(lo, hi), pivot, i }, zone(i), ptrs(i));
      }
      final.add(i);
      push(16, `${pivot} is in its final spot: everything left of it is smaller, everything right is not.`, { range: fmtRange(lo, hi), pivot, p: i });
      return i;
    };

    const sort = (lo: number, hi: number) => {
      if (lo >= hi) {
        if (lo === hi) final.add(lo);
        push(
          2,
          lo === hi
            ? `${fmtRange(lo, hi)} has one number, so it is already in place.`
            : `The range is empty, so there is nothing to sort.`,
          { range: lo <= hi ? fmtRange(lo, hi) : '(empty)' },
        );
        return;
      }
      push(4, `Partition ${fmtRange(lo, hi)} around a pivot.`, { range: fmtRange(lo, hi) });
      const p = partition(lo, hi);
      push(5, `Sort the left side ${p - 1 >= lo ? fmtRange(lo, p - 1) : '(empty)'}.`, { range: fmtRange(lo, hi), p });
      sort(lo, p - 1);
      push(6, `Sort the right side ${p + 1 <= hi ? fmtRange(p + 1, hi) : '(empty)'}.`, { range: fmtRange(lo, hi), p });
      sort(p + 1, hi);
    };

    push(1, `Call quick_sort on the whole array ${fmtRange(0, n - 1)}.`, { range: fmtRange(0, n - 1) });
    sort(0, n - 1);
    for (let x = 0; x < n; x++) final.add(x);
    push(1, `Sorted: [${nums.join(', ')}].`, {});
    return steps;
  },
};
