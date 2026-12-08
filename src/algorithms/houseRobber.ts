import type { Algorithm, CellState, Step } from '../core/types';
import { InputError, parseNumberList } from '../core/parse';

export const houseRobber: Algorithm<number[]> = {
  id: 'house-robber',
  name: 'House Robber (1D DP)',
  category: 'Dynamic Programming',
  difficulty: 'Medium',
  complexity: { time: 'O(n)', space: 'O(n)' },
  summary: 'Pick houses to rob for the most money, without ever picking two neighbours.',
  idea: [
    'dp[i] = the most money you can get from the first i houses.',
    'For house i you have two choices. Skip it: keep dp[i-1]. Take it: you must skip house i-1, so you get dp[i-2] + its money.',
    'dp[i] is the better of the two. Each answer is built from smaller answers you already know. That is dynamic programming.',
    'To see which houses were picked, walk backwards: wherever dp changed, that house was taken.',
  ],
  code: [
    'def rob(houses):',
    '    n = len(houses)',
    '    dp = [0] * (n + 1)  # dp[i]: best using first i houses',
    '    dp[1] = houses[0]',
    '    for i in range(2, n + 1):',
    '        skip = dp[i - 1]',
    '        take = dp[i - 2] + houses[i - 1]',
    '        dp[i] = max(skip, take)',
    '    return dp[n]',
  ],
  fields: [{ key: 'nums', label: 'Money in each house', defaultValue: '2, 7, 9, 3, 1, 5' }],
  legend: {
    compare: 'Used to compute',
    active: 'Being filled',
    found: 'Picked / answer',
  },
  parse: (raw) => {
    const nums = parseNumberList(raw.nums, 'nums', 'Money list');
    if (nums.length > 12) throw new InputError('Keep it to 12 houses so the table fits.', 'nums');
    if (nums.some((n) => n < 0)) throw new InputError('Money cannot be negative.', 'nums');
    return nums;
  },
  run: (houses) => {
    const n = houses.length;
    const steps: Step[] = [];
    const dp: (number | null)[] = Array(n + 1).fill(null);

    // Row 0: money in house i (column i holds house i-1, column 0 is "no houses").
    // Row 1: dp[i].
    const push = (line: number, caption: string, vars: Step['vars'], marks: Record<string, CellState> = {}) => {
      steps.push({
        view: {
          kind: 'table',
          rowHeaders: ['money', 'dp'],
          colHeaders: Array.from({ length: n + 1 }, (_, i) => `i=${i}`),
          cells: [['–', ...houses], [...dp]],
          states: { ...marks },
        },
        line,
        caption,
        vars,
      });
    };

    push(2, `There are n = ${n} houses. Column i covers the first i houses.`, { n });
    dp[0] = 0;
    push(3, 'dp[0] = 0: with no houses, you get nothing.', { n }, { '1,0': 'active' });
    dp[1] = houses[0];
    push(4, `dp[1] = ${houses[0]}: with one house, take it.`, { n }, { '0,1': 'compare', '1,1': 'active' });

    for (let i = 2; i <= n; i++) {
      const skip = dp[i - 1]!;
      const take = dp[i - 2]! + houses[i - 1];
      push(6, `Skip house ${i}: keep the best from the first ${i - 1}, which is dp[${i - 1}] = ${skip}.`, { i, skip }, {
        [`1,${i - 1}`]: 'compare',
        [`1,${i}`]: 'active',
      });
      push(
        7,
        `Take house ${i} (${houses[i - 1]}): you must skip house ${i - 1}, so ${dp[i - 2]} + ${houses[i - 1]} = ${take}.`,
        { i, skip, take },
        { [`1,${i - 2}`]: 'compare', [`0,${i}`]: 'compare', [`1,${i}`]: 'active' },
      );
      dp[i] = Math.max(skip, take);
      push(
        8,
        take > skip
          ? `Taking is better: dp[${i}] = ${take}.`
          : take === skip
            ? `Both give ${skip}: dp[${i}] = ${skip}.`
            : `Skipping is better: dp[${i}] = ${skip}.`,
        { i, skip, take, [`dp[${i}]`]: dp[i]! },
        { [`1,${i}`]: 'swap' },
      );
    }

    // Walk back to show which houses were taken.
    const picked: Record<string, CellState> = { [`1,${n}`]: 'found' };
    const taken: number[] = [];
    for (let i = n; i >= 1; ) {
      if (i === 1 || dp[i] !== dp[i - 1]) {
        picked[`0,${i}`] = 'found';
        taken.unshift(i);
        i -= 2;
      } else {
        i -= 1;
      }
    }
    push(9, `The answer is dp[${n}] = ${dp[n]}, from houses ${taken.join(', ')} (no two are neighbours).`, { answer: dp[n]! }, picked);
    return steps;
  },
};
