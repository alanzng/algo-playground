import type { Algorithm, CellState, Step } from '../core/types';
import { InputError, parseInteger, parseNumberList } from '../core/parse';
import { heapqBy, treeRows } from './heapq';

interface Input {
  k: number;
  w: number;
  profits: number[];
  capital: number[];
}

/** locked starts with every project: 12 fit in four tree rows. */
export const MAX_PROJECTS = 12;
const MAX_VALUE = 99;

const CODE = [
  'import heapq',
  '',
  'def findMaximizedCapital(k, w, profits, capital):',
  '    locked = list(zip(capital, profits))  # (capital, profit) per project',
  '    heapq.heapify(locked)  # min-heap: the least capital needed on top',
  '    ready = []  # max-heap of profits we can afford, stored as -profit',
  '    for _ in range(k):',
  '        while locked and locked[0][0] <= w:',
  '            c, p = heapq.heappop(locked)',
  '            heapq.heappush(ready, -p)',
  '        if not ready:',
  '            break  # nothing affordable, now or ever',
  '        w += -heapq.heappop(ready)  # the most profitable one',
  '    return w',
];

const LINE = {
  pairs: 4,
  heapify: 5,
  ready: 6,
  check: 8,
  unlock: 9,
  toReady: 10,
  stop: 12,
  pick: 13,
  done: 14,
};

const name = (id: number) => `P${id}`;

interface Frame {
  states?: Record<string, CellState>;
  notes?: Record<string, string>;
  loose?: number;
  gain?: number;
  vars?: Step['vars'];
}

export const ipo: Algorithm<Input> = {
  id: 'ipo',
  name: 'IPO',
  category: 'Design',
  difficulty: 'Hard',
  complexity: { time: 'O((n + k) log n)', space: 'O(n)' },
  summary:
    'Start with capital w and finish at most k projects. Each needs some capital before you can start it and adds its profit when done. End with as much capital as you can.',
  idea: [
    'Capital is a threshold, not a price: starting a project needs w ≥ its capital but spends nothing, and finishing it adds its profit. So w only ever grows.',
    'That makes greedy safe: of the projects you can afford now, take the most profitable. Any other choice leaves w smaller, and a smaller w never unlocks more.',
    "Two heaps keep both questions cheap. locked is a min-heap by capital: its top is the cheapest project you can't afford yet. ready is a max-heap of the profits you can afford.",
    'Each round, move every project with capital ≤ w from locked to ready, then take the top of ready. Projects that stay in ready wait for later rounds: they are still affordable.',
    "If ready is empty, stop early: w can't grow, so nothing new will ever become affordable.",
  ],
  code: CODE,
  fields: [
    { key: 'k', label: 'Projects allowed, k', defaultValue: '3', hint: `1 to ${MAX_PROJECTS}` },
    { key: 'w', label: 'Starting capital, w', defaultValue: '1', hint: `0 to ${MAX_VALUE}` },
    { key: 'profits', label: 'Profits', defaultValue: '1, 3, 2, 4, 6, 9, 2', hint: `Up to ${MAX_PROJECTS}, each 0 to ${MAX_VALUE}.` },
    { key: 'capital', label: 'Capital needed', defaultValue: '0, 1, 1, 2, 3, 5, 8', hint: 'One per project, in the same order.' },
  ],
  presets: [
    { label: 'LeetCode example 1', values: { k: '2', w: '0', profits: '1, 2, 3', capital: '0, 1, 1' } },
    { label: 'LeetCode example 2', values: { k: '3', w: '0', profits: '1, 2, 3', capital: '0, 1, 2' } },
    { label: 'Unlocking a chain', values: { k: '3', w: '1', profits: '1, 3, 2, 4, 6, 9, 2', capital: '0, 1, 1, 2, 3, 5, 8' } },
    { label: 'Nothing affordable', values: { k: '3', w: '0', profits: '5, 6', capital: '1, 2' } },
  ],
  legend: {
    window: 'Affordable, in ready',
    compare: 'Checked',
    active: 'In hand',
    swap: 'Just pushed',
    found: 'Picked: most profit',
    sorted: 'Finished',
  },
  parse: (raw) => {
    const k = parseInteger(raw.k, 'k', 'Projects allowed');
    if (k < 1 || k > MAX_PROJECTS) throw new InputError(`Projects allowed must be from 1 to ${MAX_PROJECTS}.`, 'k');
    const w = parseInteger(raw.w, 'w', 'Starting capital');
    if (w < 0 || w > MAX_VALUE) throw new InputError(`Starting capital must be from 0 to ${MAX_VALUE}.`, 'w');
    const list = (key: 'profits' | 'capital', label: string) => {
      const nums = parseNumberList(raw[key], key, label);
      if (nums.length > MAX_PROJECTS)
        throw new InputError(`${label} has ${nums.length} numbers. Keep it to ${MAX_PROJECTS} projects, so locked fits in four rows.`, key);
      const bad = nums.find((n) => n < 0 || n > MAX_VALUE);
      if (bad !== undefined) throw new InputError(`Keep ${label.toLowerCase()} from 0 to ${MAX_VALUE} (${bad} is not).`, key);
      return nums;
    };
    const profits = list('profits', 'Profits');
    const capital = list('capital', 'Capital needed');
    if (capital.length !== profits.length)
      throw new InputError(
        `Capital needed has ${capital.length} numbers but Profits has ${profits.length}: one of each per project.`,
        'capital',
      );
    return { k, w, profits, capital };
  },
  run: ({ k, w: start, profits, capital }) => {
    const steps: Step[] = [];
    const n = profits.length;
    /** Python compares (capital, profit) tuples field by field. */
    const lockedQ = heapqBy<number>((a, b) => capital[a] < capital[b] || (capital[a] === capital[b] && profits[a] < profits[b]));
    /** ready holds -profit, so the biggest profit is on top. */
    const readyQ = heapqBy<number>((a, b) => -profits[a] < -profits[b]);
    let locked: number[] = [];
    const ready: number[] = [];
    const done: number[] = [];
    let w = start;
    let round = 0;
    let mostLocked = 1;
    let mostReady = 1;

    const pair = (id: number) => `(${capital[id]}, ${profits[id]})`;
    const push = (line: number, caption: string, f: Frame = {}) => {
      mostLocked = Math.max(mostLocked, treeRows(locked.length));
      mostReady = Math.max(mostReady, treeRows(ready.length));
      const states: Record<string, CellState> = {};
      for (const id of ready) states[`n${id}`] = 'window';
      for (const id of done) states[`n${id}`] = 'sorted';
      Object.assign(states, f.states);
      steps.push({
        view: {
          kind: 'ipo',
          k,
          capital,
          profits,
          w,
          scale: 0, // set once the whole run is known
          round,
          locked: [...locked],
          ready: [...ready],
          loose: f.loose,
          done: [...done],
          gain: f.gain,
          states,
          notes: f.notes ?? {},
          rows: 0,
          stackRows: { locked: 0, ready: 0 },
        },
        line,
        caption,
        vars: {
          ...(round ? { round } : {}),
          w,
          ...f.vars,
          locked: `[${locked.map(pair).join(', ')}]`,
          ready: `[${ready.map((id) => String(-profits[id] || 0)).join(', ')}]`,
        },
      });
    };

    locked = Array.from({ length: n }, (_, i) => i);
    push(LINE.pairs, `One (capital, profit) pair per project, in input order. ${name(0)} needs ${capital[0]} and earns ${profits[0]}.`);
    lockedQ.heapify(locked);
    push(
      LINE.heapify,
      `heapify makes locked a min-heap in O(n). Tuples compare capital first, so the project needing the least, ${name(locked[0])} (capital ${capital[locked[0]]}), is on top.`,
      { states: { [`n${locked[0]}`]: 'compare' } },
    );
    push(LINE.ready, 'ready starts empty. It will hold the profits of projects we can afford, negated so the biggest profit is on top.');

    let stopped = false;
    for (round = 1; round <= k; round++) {
      // Unlock everything w now covers.
      for (;;) {
        if (!locked.length) {
          push(LINE.check, 'locked is empty: every project has been unlocked.', {});
          break;
        }
        const top = locked[0];
        if (capital[top] > w) {
          push(
            LINE.check,
            `locked's top, ${name(top)}, needs ${capital[top]} > w = ${w}, so stop: everything under it needs at least as much.`,
            { states: { [`n${top}`]: 'compare' } },
          );
          break;
        }
        lockedQ.pop(locked);
        push(
          LINE.unlock,
          `${name(top)} needs ${capital[top]} ≤ w = ${w}: we can afford it. Pop it off locked: c = ${capital[top]}, p = ${profits[top]}.`,
          { loose: top, states: { [`n${top}`]: 'active' }, vars: { c: capital[top], p: profits[top] } },
        );
        readyQ.push(ready, top);
        push(
          LINE.toReady,
          `Push its profit into ready, as ${-profits[top] || 0}.` +
            (ready[0] === top && ready.length > 1 ? ` It is the biggest profit there, so it rises to the top.` : ''),
          { states: { [`n${top}`]: 'swap' }, vars: { c: capital[top], p: profits[top] } },
        );
      }

      if (!ready.length) {
        push(
          LINE.stop,
          `ready is empty: nothing is affordable with w = ${w}. w only grows by finishing projects, so nothing ever will be. Stop early, after ${round - 1} of ${k} projects.`,
          { states: locked.length ? { [`n${locked[0]}`]: 'dim' } : {} },
        );
        stopped = true;
        break;
      }

      const pick = readyQ.pop(ready);
      const before = w;
      w += profits[pick];
      done.push(pick);
      const others = ready.length;
      push(
        LINE.pick,
        `Project ${round} of ${k}: take ready's top, ${name(pick)}, the most profitable we can afford. w = ${before} + ${profits[pick]} = ${w}.` +
          (!others
            ? ''
            : round < k
              ? ` The ${others === 1 ? 'other ready project waits' : `other ${others} ready projects wait`} for a later round: still affordable.`
              : ` That was the last of the ${k} allowed, so the ${others === 1 ? 'other ready project stays' : `other ${others} ready projects stay`} undone.`),
        { states: { [`n${pick}`]: 'found' }, gain: profits[pick], vars: { p: profits[pick] } },
      );
    }
    if (!stopped) round = k;

    push(
      LINE.done,
      `Return ${w}: from ${start}, ${done.length ? `${done.map(name).join(', ')} added ${done.map((id) => profits[id]).join(' + ')}` : 'no project could start'}.`,
    );

    const scale = Math.max(1, w, ...capital);
    for (const s of steps)
      Object.assign(s.view, {
        scale,
        rows: Math.max(2, mostLocked, mostReady),
        stackRows: { locked: mostLocked, ready: mostReady },
      });
    return steps;
  },
};
