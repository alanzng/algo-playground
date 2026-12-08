import type { Algorithm, CellState, Pointer, Step } from '../core/types';
import { parseNumberList } from '../core/parse';

export const mergeSort: Algorithm<number[]> = {
  id: 'merge-sort',
  name: 'Merge Sort',
  category: 'Sorting',
  difficulty: 'Medium',
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  summary: 'Split the array in half, sort each half, then merge the two sorted halves.',
  idea: [
    'An array of one number is already sorted. That is the base case.',
    'Otherwise, split the range in half and sort each half the same way (recursion).',
    'Merge two sorted halves by repeatedly taking the smaller front number of the two.',
    'There are log n levels of splitting, and each level does O(n) merging work.',
  ],
  code: [
    'def merge_sort(nums, lo, hi):',
    '    if lo >= hi:',
    '        return',
    '    mid = (lo + hi) // 2',
    '    merge_sort(nums, lo, mid)',
    '    merge_sort(nums, mid + 1, hi)',
    '    merge(nums, lo, mid, hi)',
    '',
    'def merge(nums, lo, mid, hi):',
    '    left, right = nums[lo:mid + 1], nums[mid + 1:hi + 1]',
    '    i = j = 0',
    '    k = lo',
    '    while i < len(left) and j < len(right):',
    '        if left[i] <= right[j]:',
    '            nums[k] = left[i]; i += 1',
    '        else:',
    '            nums[k] = right[j]; j += 1',
    '        k += 1',
    '    nums[k:hi + 1] = left[i:] + right[j:]',
  ],
  fields: [{ key: 'nums', label: 'Array', defaultValue: '6, 3, 8, 1, 7, 2, 5, 4' }],
  legend: {
    window: 'Current range',
    compare: 'Comparing',
    swap: 'Just placed',
    sorted: 'Merged',
    found: 'Sorted',
  },
  parse: (raw) => parseNumberList(raw.nums),
  run: (input) => {
    const nums = [...input];
    const ids = nums.map((_, i) => i);
    const n = nums.length;
    const steps: Step[] = [];

    const push = (
      line: number,
      caption: string,
      vars: Step['vars'],
      marks: Record<number, CellState> = {},
      pointers: Pointer[] = [],
    ) => {
      steps.push({
        view: { kind: 'array', display: 'bars', values: [...nums], ids: [...ids], states: { ...marks }, pointers },
        line,
        caption,
        vars,
      });
    };

    const range = (lo: number, hi: number, state: CellState = 'window') => {
      const m: Record<number, CellState> = {};
      for (let x = lo; x <= hi; x++) m[x] = state;
      return m;
    };
    const fmtRange = (lo: number, hi: number) => `[${lo}..${hi}]`;

    const merge = (lo: number, mid: number, hi: number, depth: number) => {
      // Elements carry their ids, so the display can show progress as one permutation of the range:
      // merged so far | what is left of `left` | what is left of `right`.
      const left = nums.slice(lo, mid + 1).map((v, x) => ({ v, id: ids[lo + x] }));
      const right = nums.slice(mid + 1, hi + 1).map((v, x) => ({ v, id: ids[mid + 1 + x] }));
      const merged: { v: number; id: number }[] = [];
      let i = 0;
      let j = 0;

      const layout = () => {
        const all = [...merged, ...left.slice(i), ...right.slice(j)];
        all.forEach((e, x) => {
          nums[lo + x] = e.v;
          ids[lo + x] = e.id;
        });
      };
      const k = () => lo + merged.length;
      const ptrs = (): Pointer[] => {
        const p: Pointer[] = [];
        if (i < left.length) p.push({ label: 'i', index: k() });
        if (j < right.length) p.push({ label: 'j', index: k() + (left.length - i) });
        return p;
      };
      const marks = (extra: Record<number, CellState> = {}) => ({
        ...range(lo, hi),
        ...range(lo, k() - 1, 'sorted'),
        ...extra,
      });
      const vars = () => ({ range: fmtRange(lo, hi), depth, i, j, k: k() });

      push(
        10,
        `Merge the sorted halves ${fmtRange(lo, mid)} and ${fmtRange(mid + 1, hi)}.`,
        { range: fmtRange(lo, hi), depth },
        { ...range(lo, mid), ...range(mid + 1, hi) },
      );
      push(12, `i and j point at the front of each half. k = ${lo} is where the next smallest number goes.`, vars(), marks(), ptrs());

      while (i < left.length && j < right.length) {
        const li = k();
        const rj = k() + (left.length - i);
        const a = left[i].v;
        const b = right[j].v;
        if (a <= b) {
          push(14, `${a} ≤ ${b}: the left front is smaller (ties go left, which keeps the sort stable).`, vars(), marks({ [li]: 'compare', [rj]: 'compare' }), ptrs());
          merged.push(left[i]);
          i++;
          layout();
          push(15, `Place ${a} at k and move i forward.`, vars(), marks({ [k() - 1]: 'swap' }), ptrs());
        } else {
          push(16, `${a} > ${b}: the right front is smaller.`, vars(), marks({ [li]: 'compare', [rj]: 'compare' }), ptrs());
          merged.push(right[j]);
          j++;
          layout();
          push(17, `Place ${b} at k and move j forward.`, vars(), marks({ [k() - 1]: 'swap' }), ptrs());
        }
      }

      const restFrom = k();
      merged.push(...left.slice(i), ...right.slice(j));
      i = left.length;
      j = right.length;
      layout();
      // The loop always ends with exactly one half still holding numbers.
      push(19, 'One half is used up. The rest of the other half is already sorted, so copy it straight in.', vars(), {
        ...range(lo, hi, 'sorted'),
        ...range(restFrom, hi, 'swap'),
      });
      push(7, `${fmtRange(lo, hi)} is now sorted: ${nums.slice(lo, hi + 1).join(', ')}.`, { range: fmtRange(lo, hi), depth }, range(lo, hi, 'sorted'));
    };

    const sort = (lo: number, hi: number, depth: number) => {
      if (lo >= hi) {
        push(2, `${fmtRange(lo, hi)} has one number, so it is already sorted.`, { range: fmtRange(lo, hi), depth }, range(lo, hi));
        return;
      }
      push(2, `${fmtRange(lo, hi)} has ${hi - lo + 1} numbers, so split it.`, { range: fmtRange(lo, hi), depth }, range(lo, hi));
      const mid = Math.floor((lo + hi) / 2);
      push(4, `mid = (${lo} + ${hi}) // 2 = ${mid}.`, { range: fmtRange(lo, hi), depth, mid }, range(lo, hi), [
        { label: 'mid', index: mid },
      ]);
      push(5, `Sort the left half ${fmtRange(lo, mid)} first.`, { range: fmtRange(lo, hi), depth, mid }, range(lo, mid));
      sort(lo, mid, depth + 1);
      push(6, `Now sort the right half ${fmtRange(mid + 1, hi)}.`, { range: fmtRange(lo, hi), depth, mid }, range(mid + 1, hi));
      sort(mid + 1, hi, depth + 1);
      merge(lo, mid, hi, depth);
    };

    push(1, `Call merge_sort on the whole array ${fmtRange(0, n - 1)}.`, { range: fmtRange(0, n - 1), depth: 0 });
    sort(0, n - 1, 0);
    push(1, `Sorted: [${nums.join(', ')}].`, {}, range(0, n - 1, 'found'));
    return steps;
  },
};
