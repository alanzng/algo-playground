import type { Algorithm, CellState, Step, WindowMedianView } from '../core/types';
import { InputError, parseInteger, parseNumberList } from '../core/parse';
import { heapq, pyFloat, treeRows, type Item } from './heapq';

interface Input {
  nums: number[];
  k: number;
}

/** A heap can end up holding every number, dead ones included: 12 fit in four rows. */
export const MAX_NUMS = 12;

const CODE = [
  'import heapq',
  'from collections import defaultdict',
  '',
  'def medianSlidingWindow(nums, k):',
  '    lo, hi = [], []  # smaller half: max-heap of -num; larger half: min-heap',
  '    dead = defaultdict(int)  # number -> copies waiting to be deleted',
  '    for x in nums[:k]:',
  '        heapq.heappush(lo, -x)',
  '    for _ in range(k // 2):',
  '        heapq.heappush(hi, -heapq.heappop(lo))',
  '',
  '    def median():',
  '        return float(-lo[0]) if k % 2 else (-lo[0] + hi[0]) / 2',
  '',
  '    res = [median()]',
  '    for i in range(k, len(nums)):',
  '        out, x = nums[i - k], nums[i]',
  '        dead[out] += 1  # delete it later, once it reaches a top',
  '        balance = -1 if out <= -lo[0] else 1  # who lost a live number',
  '        if x <= -lo[0]:',
  '            heapq.heappush(lo, -x)',
  '            balance += 1',
  '        else:',
  '            heapq.heappush(hi, x)',
  '            balance -= 1',
  '        if balance < 0:  # lo is one live number short',
  '            heapq.heappush(lo, -heapq.heappop(hi))',
  '        elif balance > 0:  # hi is one live number short',
  '            heapq.heappush(hi, -heapq.heappop(lo))',
  '        while lo and dead[-lo[0]]:',
  '            dead[-lo[0]] -= 1',
  '            heapq.heappop(lo)',
  '        while hi and dead[hi[0]]:',
  '            dead[hi[0]] -= 1',
  '            heapq.heappop(hi)',
  '        res.append(median())',
  '    return res',
];

const LINE = {
  fillLo: 8,
  split: 10,
  noSplit: 9,
  first: 15,
  slide: 17,
  markDead: 18,
  balance: 19,
  pushLo: 21,
  balanceUpLo: 22,
  pushHi: 24,
  balanceDownHi: 25,
  checkShort: 26,
  moveToLo: 27,
  moveToHi: 29,
  checkLo: 30,
  countLo: 31,
  popLo: 32,
  checkHi: 33,
  countHi: 34,
  popHi: 35,
  append: 36,
  done: 37,
};

const list = (xs: (string | number)[]) => `[${xs.join(', ')}]`;

interface Frame {
  states?: Record<string, CellState>;
  notes?: Record<string, string>;
  loose?: Item;
  pointers?: WindowMedianView['pointers'];
  vars?: Step['vars'];
}

export const slidingWindowMedian: Algorithm<Input> = {
  id: 'sliding-window-median',
  name: 'Sliding Window Median',
  category: 'Design',
  difficulty: 'Hard',
  complexity: { time: 'O(n log n)', space: 'O(n)' },
  summary:
    'Slide a window of k numbers along an array and report the median of every window. Two heaps hold the halves; numbers that leave are deleted lazily.',
  idea: [
    "Start from Find Median from Data Stream: lo, a max-heap, holds the window's smaller half and hi, a min-heap, its larger half. The median sits on the tops.",
    'The new problem is removal. The number leaving the window can be anywhere inside a heap, and a heap can only remove its top quickly.',
    "So don't remove it yet. Count it in dead and leave it where it is. It does no harm until it reaches a top, where it would be read as the median; at a top, popping it is cheap.",
    'balance tracks live numbers only: -1 or +1 for the half that lost the leaving number, +1 or -1 for the half that got the new one. If one half ends up short, move one number across.',
    'Every top is live before a median is read, so the answer is always right. The heaps may hold dead numbers too, so each push or pop is O(log n), not O(log k), in the worst case.',
  ],
  code: CODE,
  fields: [
    { key: 'nums', label: 'Array', defaultValue: '1, 3, -1, -3, 5, 3, 6, 7', hint: `Up to ${MAX_NUMS} numbers.`, inputMode: 'text' },
    { key: 'k', label: 'Window size k', defaultValue: '3' },
  ],
  presets: [
    { label: 'LeetCode example 1', values: { nums: '1, 3, -1, -3, 5, 3, 6, 7', k: '3' } },
    { label: 'LeetCode example 2', values: { nums: '1, 2, 3, 4, 2, 3, 1, 4, 2', k: '3' } },
    { label: 'Even window', values: { nums: '5, 2, 8, 1, 9, 3, 7', k: '4' } },
    { label: 'Dead numbers pile up', values: { nums: '1, 2, 3, 4, 5, 6, 7, 8, 9, 10', k: '3' } },
  ],
  legend: {
    window: 'In the window',
    compare: 'Checked',
    active: 'Arriving, or in hand',
    swap: 'Just pushed',
    dim: 'Left the window: dead',
    found: 'Median',
  },
  parse: (raw) => {
    const nums = parseNumberList(raw.nums);
    if (nums.length > MAX_NUMS)
      throw new InputError(`Array has ${nums.length} numbers. Keep it to ${MAX_NUMS}, so each heap fits in four rows.`, 'nums');
    const k = parseInteger(raw.k, 'k', 'Window size');
    if (k < 1 || k > nums.length) throw new InputError(`Window size must be from 1 to ${nums.length} (the array length).`, 'k');
    return { nums, k };
  },
  run: ({ nums, k }) => {
    const steps: Step[] = [];
    const lo: Item[] = [];
    const hi: Item[] = [];
    const loHeap = heapq((it) => -it.value);
    const hiHeap = heapq((it) => it.value);
    /** Ids marked dead and still in a heap. */
    const deadIds = new Set<number>();
    /** dead, in Python dict order: a lookup like dead[v] adds v with 0. */
    const dead = new Map<number, number>();
    const res: string[] = [];
    let start = 0;
    let mostLo = 1;
    let mostHi = 1;

    const look = (v: number) => {
      if (!dead.has(v)) dead.set(v, 0);
      return dead.get(v)!;
    };
    const pending = () => [...dead].filter(([, c]) => c > 0);
    const neg = (v: number) => String(-v || 0);
    const windowStates = () => {
      const st: Record<string, CellState> = {};
      for (let j = start; j < start + k; j++) st[`a${j}`] = 'window';
      return st;
    };
    const median = () => (k % 2 ? lo[0].value : (lo[0].value + hi[0].value) / 2);

    const push = (line: number, caption: string, f: Frame = {}) => {
      mostLo = Math.max(mostLo, treeRows(lo.length));
      mostHi = Math.max(mostHi, treeRows(hi.length));
      const states: Record<string, CellState> = { ...windowStates() };
      for (const id of deadIds) states[`n${id}`] = 'dim';
      Object.assign(states, f.states);
      steps.push({
        view: {
          kind: 'window-median',
          nums,
          k,
          pointers: f.pointers ?? [],
          lo: lo.map((it) => ({ ...it })),
          hi: hi.map((it) => ({ ...it })),
          loose: f.loose && { ...f.loose },
          dead: [...deadIds],
          pending: pending().map(([value, count]) => ({ value, count })),
          result: [...res],
          states,
          notes: f.notes ?? {},
          rows: 0, // set once the whole run is known
          stackRows: { lo: 0, hi: 0 },
        },
        line,
        caption,
        vars: {
          ...f.vars,
          lo: list(lo.map((it) => neg(it.value))),
          hi: list(hi.map((it) => it.value)),
          dead: `{${pending()
            .map(([v, c]) => `${v}: ${c}`)
            .join(', ')}}`,
        },
      });
    };

    const sortedWindow = () => list(nums.slice(start, start + k).sort((a, b) => a - b));
    const takeMedian = (line: number, lead: string, vars: Step['vars']) => {
      const out = pyFloat(median());
      res.push(out);
      const tops = k % 2 ? { [`n${lo[0].id}`]: 'found' as const } : { [`n${lo[0].id}`]: 'found' as const, [`n${hi[0].id}`]: 'found' as const };
      push(
        line,
        `${lead}Window sorted: ${sortedWindow()}. ` +
          (k % 2
            ? `k is odd, so the median is lo's top: ${out}.`
            : `k is even, so the median is (lo's top + hi's top) / 2 = (${lo[0].value} + ${hi[0].value}) / 2 = ${out}.`),
        { states: { ...tops, [`r${res.length - 1}`]: 'found' }, vars: { ...vars, res: list(res) } },
      );
    };

    // ---------- The first window ----------
    for (let j = 0; j < k; j++) loHeap.push(lo, { id: j, value: nums[j] });
    const firstStates: Record<string, CellState> = {};
    for (let j = 0; j < k; j++) firstStates[`n${j}`] = 'swap';
    push(
      LINE.fillLo,
      `Push the first window, ${list(nums.slice(0, k))}, into lo. lo stores each number negated: heapq heaps are min-heaps, so negating puts the largest on top, ${lo[0].value}.`,
      { states: firstStates },
    );
    if (k === 1) {
      push(LINE.noSplit, 'k // 2 is 0: with one number in the window, hi stays empty and lo holds the median.');
    }
    for (let j = 0; j < k >> 1; j++) {
      const moved = loHeap.pop(lo);
      hiHeap.push(hi, moved);
      push(
        LINE.split,
        `Move lo's largest, ${moved.value}, into hi (${j + 1} of ${k >> 1}). hi gets ${k >> 1 === 1 ? 'the largest number' : `the larger ${k >> 1}`}; lo keeps the smaller ${k - (k >> 1)}.`,
        { states: { [`n${moved.id}`]: 'swap' } },
      );
    }
    takeMedian(LINE.first, '', {});

    // ---------- Slide ----------
    for (let i = k; i < nums.length; i++) {
      const outAt = i - k;
      const out = nums[outAt];
      const x = nums[i];
      start = outAt + 1;
      const pointers = [
        { label: 'out', index: outAt },
        { label: 'x', index: i },
      ];
      const arrive = { [`a${outAt}`]: 'dim' as const, [`a${i}`]: 'active' as const };
      let vars: Step['vars'] = { i, out, x };

      push(LINE.slide, `Slide the window one step: nums[${outAt}] = ${out} leaves and nums[${i}] = ${x} arrives.`, {
        pointers,
        states: arrive,
        vars,
      });

      // Which half loses a live number: decided by value, against lo's top.
      const top = lo[0].value;
      const fromLo = out <= top;
      const side = fromLo ? lo : hi;
      const victim =
        side.find((it) => it.id === outAt && !deadIds.has(it.id)) ??
        side.find((it) => it.value === out && !deadIds.has(it.id)) ??
        [...lo, ...hi].find((it) => it.value === out && !deadIds.has(it.id))!;
      deadIds.add(victim.id);
      dead.set(out, look(out) + 1);
      push(
        LINE.markDead,
        (side[0]?.id === victim.id
          ? `${out} has to go. It happens to be ${fromLo ? "lo's" : "hi's"} top, but a leaving number can be anywhere in its heap, so the code never digs: it just counts ${out} in dead, to delete once it is on top.`
          : `${out} has to go, but it is inside ${fromLo ? 'lo' : 'hi'}, not on top, and a heap can only remove its top quickly. So just count it in dead: it is deleted later, once it reaches a top.`) +
          (victim.id !== outAt ? ` (${out} is in the window more than once; equal numbers, so any copy will do.)` : ''),
        { pointers, states: { ...arrive, [`n${victim.id}`]: 'dim' }, vars },
      );

      let balance = fromLo ? -1 : 1;
      vars = { ...vars, balance };
      push(
        LINE.balance,
        fromLo
          ? `${out} ≤ lo's top, ${top}, so it was in the smaller half: lo just lost a live number. balance = -1.`
          : `${out} > lo's top, ${top}, so it was in the larger half: hi just lost a live number. balance = 1.`,
        { pointers, states: { ...arrive, [`n${lo[0].id}`]: 'compare' }, vars },
      );

      const item = { id: i, value: x };
      const toLo = x <= lo[0].value;
      if (toLo) {
        const t = lo[0].value;
        loHeap.push(lo, item);
        push(LINE.pushLo, `${x} ≤ lo's top, ${t}, so ${x} belongs in the smaller half: push it into lo, as ${neg(x)}.`, {
          pointers,
          states: { ...arrive, [`n${i}`]: 'swap' },
          vars,
        });
        balance += 1;
      } else {
        const t = lo[0].value;
        hiHeap.push(hi, item);
        push(LINE.pushHi, `${x} > lo's top, ${t}, so ${x} belongs in the larger half: push it into hi.`, {
          pointers,
          states: { ...arrive, [`n${i}`]: 'swap' },
          vars,
        });
        balance -= 1;
      }
      vars = { ...vars, balance };
      push(
        toLo ? LINE.balanceUpLo : LINE.balanceDownHi,
        balance === 0
          ? `balance = 0: ${out} left and ${x} arrived on the same side, so both halves keep their live counts.`
          : balance < 0
            ? `balance = ${balance}: lo lost a live number and hi gained one, so lo is one short.`
            : `balance = ${balance}: hi lost a live number and lo gained one, so hi is one short.`,
        { pointers, states: arrive, vars },
      );

      // Rebalance by moving one top across.
      if (balance === 0) {
        push(LINE.checkShort, 'balance is 0: neither half is short, so nothing moves.', { pointers, states: arrive, vars });
      } else {
        const toLoSide = balance < 0;
        const line = toLoSide ? LINE.moveToLo : LINE.moveToHi;
        const moved = toLoSide ? hiHeap.pop(hi) : loHeap.pop(lo);
        push(
          line,
          toLoSide
            ? `lo is one live number short: pop hi's smallest, ${moved.value}. It is ≥ everything in lo, so it can join the smaller half.`
            : `hi is one live number short: pop lo's largest, ${moved.value}. It is ≤ everything in hi, so it can join the larger half.`,
          { pointers, loose: moved, states: { ...arrive, [`n${moved.id}`]: 'active' }, vars },
        );
        if (toLoSide) loHeap.push(lo, moved);
        else hiHeap.push(hi, moved);
        push(line, `Push ${moved.value} into ${toLoSide ? 'lo' : 'hi'}. Both halves have their live counts back.`, {
          pointers,
          states: { ...arrive, [`n${moved.id}`]: 'swap' },
          vars,
        });
      }

      // Delete dead numbers that have reached a top.
      const prune = (name: 'lo' | 'hi') => {
        const h = name === 'lo' ? lo : hi;
        const heap = name === 'lo' ? loHeap : hiHeap;
        const [check, count, pop] =
          name === 'lo' ? [LINE.checkLo, LINE.countLo, LINE.popLo] : [LINE.checkHi, LINE.countHi, LINE.popHi];
        for (;;) {
          if (!h.length) {
            push(check, `hi is empty (k = 1): nothing to check.`, { pointers, states: arrive, vars });
            return;
          }
          const t = h[0];
          if (!look(t.value)) {
            const waiting = h.filter((it) => deadIds.has(it.id)).length;
            push(
              check,
              `${name}'s top, ${t.value}, is live, so stop.` +
                (waiting
                  ? ` ${waiting === 1 ? 'A dead number waits' : `${waiting} dead numbers wait`} deeper in ${name}; ${waiting === 1 ? 'it is' : 'they are'} not on top, so ${waiting === 1 ? 'it' : 'they'} can't be read as the median.`
                  : ''),
              { pointers, states: { ...arrive, [`n${t.id}`]: 'compare' }, vars },
            );
            return;
          }
          push(check, `${name}'s top, ${t.value}, is dead: it left the window. Now it is on top, it can be popped.`, {
            pointers,
            states: { ...arrive, [`n${t.id}`]: 'compare' },
            vars,
          });
          // Equal numbers are interchangeable: if this copy isn't the one marked, it takes the mark's place.
          const swapped = !deadIds.has(t.id);
          if (swapped) deadIds.delete([...deadIds].find((id) => [...lo, ...hi].find((it) => it.id === id)?.value === t.value)!);
          else deadIds.delete(t.id);
          dead.set(t.value, look(t.value) - 1);
          push(
            count,
            `dead[${t.value}] -= 1: one fewer ${t.value} waiting.` + (swapped ? ` (This ${t.value} is a copy of the dead one; equal numbers, so it can go instead.)` : ''),
            { pointers, states: { ...arrive, [`n${t.id}`]: 'dim' }, vars },
          );
          heap.pop(h);
          push(
            pop,
            `Pop it. ${h.length ? `${name}'s next number rises to the top: ${h[0].value}.` : `${name} is empty now.`}`,
            { pointers, loose: t, states: { ...arrive, [`n${t.id}`]: 'dim' }, notes: { [`n${t.id}`]: 'deleted' }, vars },
          );
        }
      };
      prune('lo');
      prune('hi');

      takeMedian(LINE.append, 'Both tops are live now. ', { ...vars });
    }

    const left = deadIds.size;
    push(
      LINE.done,
      `Return ${list(res)}. Every median was read from live tops.` +
        (left
          ? ` ${left === 1 ? 'One dead number' : `${left} dead numbers`} never reached a top, so ${left === 1 ? 'it' : 'they'} never had to be removed at all.`
          : ' Each dead number was popped once, when it reached a top.'),
      { states: Object.fromEntries(res.map((_, j) => [`r${j}`, 'found' as const])) },
    );

    for (const s of steps)
      Object.assign(s.view, { rows: Math.max(2, mostLo, mostHi), stackRows: { lo: mostLo, hi: mostHi } });
    return steps;
  },
};
