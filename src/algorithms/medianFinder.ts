import type { Algorithm, CellState, MedianView, Step } from '../core/types';
import { InputError } from '../core/parse';

/** One call on a MedianFinder: add a number, or ask for the median so far. */
export type StreamOp = { name: 'add'; num: number } | { name: 'median' };

/** Each heap then holds at most 7 numbers, mid-call included: three rows of a tree. */
export const MAX_NUMS = 12;
export const MAX_CALLS = 24;
const MAX_ABS = 999;
const FIELD = 'calls';
const HELP = 'List numbers to add and the word median, e.g. 5, 15, median.';

const EXAMPLE = '5, 15, median, 1, median, 3, median, 8, median';

const CODE = [
  'import heapq',
  '',
  'class MedianFinder:',
  '    def __init__(self):',
  '        self.lo = []  # smaller half: a max-heap, stored as -num',
  '        self.hi = []  # larger half: a min-heap',
  '',
  '    def addNum(self, num):',
  '        heapq.heappush(self.lo, -num)',
  '        x = -heapq.heappop(self.lo)  # largest of the smaller half',
  '        heapq.heappush(self.hi, x)',
  '        if len(self.hi) > len(self.lo):',
  '            y = heapq.heappop(self.hi)  # smallest of the larger half',
  '            heapq.heappush(self.lo, -y)',
  '',
  '    def findMedian(self):',
  '        if len(self.lo) > len(self.hi):',
  '            return float(-self.lo[0])',
  '        return (-self.lo[0] + self.hi[0]) / 2',
];

const LINE = {
  done: 3,
  init: 6,
  pushLo: 9,
  popLo: 10,
  pushHi: 11,
  sizes: 12,
  popHi: 13,
  backToLo: 14,
  odd: 17,
  returnOdd: 18,
  returnEven: 19,
};

/** Python's repr of a float: 2.0, 1.5, -0.5. */
export const pyFloat = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));

const callLabel = (op: StreamOp) => (op.name === 'add' ? `addNum(${op.num})` : 'findMedian()');
const levels = (n: number) => (n === 1 ? 'level' : 'levels');
const count = (n: number, noun: string) => `${n === 1 ? 'the one' : `the ${n}`} ${noun}${n === 1 ? '' : 's'}`;
/** How lo stores a number: negated, and 0 rather than -0, as Python prints it. */
const neg = (n: number) => String(-n || 0);

// ---------- Parsing ----------

const toNumber = (text: unknown, shown: string): number => {
  const n = typeof text === 'number' ? text : /^-?\d+$/.test(String(text)) ? Number(text) : NaN;
  if (!Number.isInteger(n)) throw new InputError(`addNum takes one whole number: "${shown}".`, FIELD);
  if (Math.abs(n) > MAX_ABS) throw new InputError(`Keep numbers from -${MAX_ABS} to ${MAX_ABS} ("${shown}" has ${n}).`, FIELD);
  return n;
};

/** LeetCode's input: ["MedianFinder", "addNum", "findMedian"] then [[], [1], []]. */
function fromArrays(text: string): StreamOp[] {
  const bad = new InputError(
    'Can\'t read LeetCode\'s two arrays. Paste the calls, then their arguments: ["MedianFinder","addNum","findMedian"] [[],[1],[]].',
    FIELD,
  );
  const m = text.match(/^\s*(\[[^\]]*\])\s*,?\s*(\[[\s\S]*\])\s*$/);
  if (!m) throw bad;
  let names: unknown, args: unknown;
  try {
    names = JSON.parse(m[1]);
    args = JSON.parse(m[2]);
  } catch {
    throw bad;
  }
  if (!Array.isArray(names) || !Array.isArray(args)) throw bad;
  if (names.length !== args.length)
    throw new InputError(`The arrays have ${names.length} calls but ${args.length} argument lists: one each, please.`, FIELD);
  const ops: StreamOp[] = [];
  names.forEach((name, i) => {
    const arg: unknown[] = Array.isArray(args[i]) ? args[i] : [];
    if (name === 'MedianFinder') return;
    if (name === 'addNum') {
      if (arg.length !== 1) throw new InputError(`addNum takes one number: argument list ${i + 1} has ${arg.length}.`, FIELD);
      ops.push({ name: 'add', num: toNumber(arg[0], `addNum(${String(arg[0])})`) });
    } else if (name === 'findMedian') ops.push({ name: 'median' });
    else throw new InputError(`Unknown call "${String(name)}". A MedianFinder only has addNum and findMedian.`, FIELD);
  });
  return ops;
}

/** "5, 15, median", "addNum(1); findMedian()" or lines from LeetCode's explanation. */
function fromCalls(text: string): StreamOp[] {
  const chunks = text
    .replace(/\/\/.*$/gm, '') // comments
    .replace(/\(([^)]*)\)/g, (_, args: string) => ` ${args.replace(/,/g, ' ')} `) // addNum(1) → addNum 1
    .split(/[,;\n]/)
    .map((c) => c.trim().replace(/^[A-Za-z_]\w*\./, '')) // medianFinder.addNum → addNum
    .filter((c) => c !== '');
  const ops: StreamOp[] = [];
  for (const chunk of chunks) {
    const shown = chunk.replace(/\s+/g, ' ');
    // The constructor line, e.g. "MedianFinder medianFinder = new MedianFinder()": nothing to set.
    if (/medianfinder/i.test(chunk)) continue;
    const words = chunk.split(/\s+/);
    if (words.every((w) => /^-?\d+$/.test(w))) {
      for (const w of words) ops.push({ name: 'add', num: toNumber(w, w) });
      continue;
    }
    const [word, ...args] = words;
    const name = word.toLowerCase();
    if (name === 'add' || name === 'addnum') {
      if (args.length !== 1) throw new InputError(`addNum takes one whole number: "${shown}".`, FIELD);
      ops.push({ name: 'add', num: toNumber(args[0], shown) });
    } else if (name === 'median' || name === 'findmedian') {
      if (args.length) throw new InputError(`findMedian takes no number: "${shown}".`, FIELD);
      ops.push({ name: 'median' });
    } else throw new InputError(`Can't read "${shown}". ${HELP}`, FIELD);
  }
  return ops;
}

export function parseStream(text: string): StreamOp[] {
  const ops = /^\s*\[/.test(text) ? fromArrays(text) : fromCalls(text);
  if (ops.length === 0) throw new InputError(`Calls is empty. ${HELP}`, FIELD);
  const adds = ops.filter((op) => op.name === 'add').length;
  if (adds > MAX_NUMS)
    throw new InputError(`That is ${adds} numbers. Keep it to ${MAX_NUMS}, so each heap fits in three rows.`, FIELD);
  if (ops.length > MAX_CALLS) throw new InputError(`That is ${ops.length} calls. Keep it to ${MAX_CALLS}.`, FIELD);
  if (ops[0].name === 'median') throw new InputError('Add a number before the first median: with none, there is no middle.', FIELD);
  return ops;
}

// ---------- heapq, item by item ----------

interface Item {
  id: number;
  value: number;
}

/**
 * Python's heapq on items ordered by `key` (lo stores -num, so its key is
 * -value). Same moves as CPython's, so the lists match real Python's.
 */
function heapq(key: (it: Item) => number) {
  const lt = (a: Item, b: Item) => key(a) < key(b);
  /** Move h[pos] up towards `start` while it beats its parent; return where it stops. */
  const siftdown = (h: Item[], start: number, pos: number) => {
    const item = h[pos];
    while (pos > start) {
      const parent = (pos - 1) >> 1;
      if (!lt(item, h[parent])) break;
      h[pos] = h[parent];
      pos = parent;
    }
    h[pos] = item;
    return pos;
  };
  /** CPython's _siftup: send h[pos] down the smaller-child path to a leaf, then back up. */
  const siftup = (h: Item[], pos: number) => {
    const start = pos;
    const item = h[pos];
    let child = 2 * pos + 1;
    while (child < h.length) {
      const right = child + 1;
      if (right < h.length && !lt(h[child], h[right])) child = right;
      h[pos] = h[child];
      pos = child;
      child = 2 * pos + 1;
    }
    h[pos] = item;
    siftdown(h, start, pos);
  };
  return {
    /** heappush; returns the index the item settles at. */
    push(h: Item[], item: Item) {
      h.push(item);
      return siftdown(h, 0, h.length - 1);
    },
    pop(h: Item[]): Item {
      const last = h.pop()!;
      if (!h.length) return last;
      const top = h[0];
      h[0] = last;
      siftup(h, 0);
      return top;
    },
  };
}

const depth = (i: number) => Math.floor(Math.log2(i + 1));
const rows = (n: number) => (n === 0 ? 0 : depth(n - 1) + 1);

interface Frame {
  states?: Record<string, CellState>;
  notes?: Record<string, string>;
  loose?: Item;
  median?: string;
  vars?: Step['vars'];
}

export const medianFinder: Algorithm<StreamOp[]> = {
  id: 'find-median-from-data-stream',
  name: 'Find Median from Data Stream',
  category: 'Design',
  difficulty: 'Hard',
  complexity: { time: 'O(log n) add, O(1) median', space: 'O(n)' },
  summary:
    'Numbers arrive one at a time, and at any moment you may be asked for the median of all of them so far. Two heaps keep the middle in reach.',
  idea: [
    'Sorting on every request costs O(n log n). But the median only needs the middle: keep the smaller half and the larger half apart, and know the biggest of one and the smallest of the other.',
    "lo is a max-heap of the smaller half: its top is the largest small number. hi is a min-heap of the larger half: its top is the smallest large number. The median is lo's top, or the average of both tops.",
    "Python's heapq only makes min-heaps, so lo stores every number negated: -9 < -5, so 9 sits on top.",
    "addNum keeps two rules. Order: every number in lo is ≤ every number in hi. Size: lo holds as many as hi, or one more. A new number goes into lo, lo's largest moves to hi, and if hi is then bigger, hi's smallest moves back.",
    'A push or pop is O(log n) and addNum does at most five, so it is O(log n). findMedian only reads the tops: O(1).',
  ],
  code: CODE,
  fields: [
    {
      key: FIELD,
      label: 'Calls',
      defaultValue: EXAMPLE,
      hint: `Numbers to add, and median. Up to ${MAX_NUMS} numbers from -${MAX_ABS} to ${MAX_ABS}. LeetCode's two input arrays, or lines like medianFinder.addNum(1);, work too.`,
      multiline: true,
      inputMode: 'text',
    },
  ],
  presets: [
    { label: 'LeetCode example 1', values: { [FIELD]: '1, 2, median, 3, median' } },
    { label: 'Mixed stream', values: { [FIELD]: EXAMPLE } },
    { label: 'Rising numbers', values: { [FIELD]: '1, 2, 3, 4, 5, 6, median' } },
    { label: 'Repeats and negatives', values: { [FIELD]: '-2, 7, -2, median, 0, 7, median, -2, median' } },
  ],
  legend: {
    compare: 'Checked',
    active: 'Popped, in hand',
    swap: 'Just pushed',
    found: 'Median',
  },
  parse: (raw) => parseStream(raw[FIELD]),
  run: (ops) => {
    const steps: Step[] = [];
    const lo: Item[] = [];
    const hi: Item[] = [];
    const loHeap = heapq((it) => -it.value);
    const hiHeap = heapq((it) => it.value);
    const tape: MedianView['tape'] = [{ label: 'MedianFinder()' }, ...ops.map((op) => ({ label: callLabel(op) }))];
    let current = 0;
    let nextId = 0;
    let mostRows = 1;

    const list = (h: Item[], sign: 1 | -1) => `[${h.map((it) => (sign < 0 ? neg(it.value) : String(it.value))).join(', ')}]`;

    const push = (line: number, caption: string, f: Frame = {}) => {
      mostRows = Math.max(mostRows, rows(lo.length), rows(hi.length));
      steps.push({
        view: {
          kind: 'median',
          tape: tape.map((t) => ({ ...t })),
          current,
          lo: lo.map((it) => ({ ...it })),
          hi: hi.map((it) => ({ ...it })),
          loose: f.loose && { ...f.loose },
          median: f.median,
          states: f.states ?? {},
          notes: f.notes ?? {},
          rows: 0, // set once the whole run is known
          most: 0,
        },
        line,
        caption,
        vars: { ...f.vars, lo: list(lo, -1), hi: list(hi, 1), 'len(lo)': lo.length, 'len(hi)': hi.length },
      });
    };

    const sift = (at: number, size: number, word: 'larger' | 'smaller') => {
      const rose = depth(size - 1) - depth(at);
      if (size === 1) return 'It is the only one there.';
      if (at === 0) return `It is the ${word === 'larger' ? 'largest' : 'smallest'} there, so it sifts up to the top.`;
      if (rose) return `It sifts up ${rose} ${levels(rose)}, past ${word === 'larger' ? 'smaller' : 'larger'} parents.`;
      return `Its parent is already ${word === 'larger' ? 'at least as big' : 'no bigger'}, so it stays where it landed.`;
    };

    tape[0].out = 'null';
    push(LINE.init, 'MedianFinder(): two empty heaps. lo will hold the smaller half of the numbers, hi the larger half.');

    ops.forEach((op, i) => {
      current = i + 1;
      const call = tape[current].label;

      if (op.name === 'median') {
        const odd = lo.length > hi.length;
        const n = lo.length + hi.length;
        const a = lo[0];
        const b = hi[0];
        const vars: Step['vars'] = { call };
        push(
          LINE.odd,
          odd
            ? `${call}: ${n} numbers, an odd count. lo holds the extra one, so the middle number is lo's top, ${a.value}.`
            : `${call}: ${n} numbers, an even count. The median is halfway between the two middle numbers: lo's top ${a.value} and hi's top ${b.value}.`,
          { states: odd ? { [`n${a.id}`]: 'compare' } : { [`n${a.id}`]: 'compare', [`n${b.id}`]: 'compare' }, median: '?', vars },
        );
        const value = odd ? a.value : (a.value + b.value) / 2;
        const out = pyFloat(value);
        tape[current].out = out;
        push(
          odd ? LINE.returnOdd : LINE.returnEven,
          odd
            ? n === 1
              ? `Return ${out}: with one number, that number is the median.`
              : `Return ${out}. In lo, ${count(lo.length - 1, 'other number')} ${lo.length === 2 ? 'is' : 'are'} ≤ it; in hi, ${count(hi.length, 'number')} ${hi.length === 1 ? 'is' : 'are'} ≥ it, so it is the middle. Reading a heap's top is O(1): nothing was sorted.`
            : `Return (${a.value} + ${b.value}) / 2 = ${out}. Both are heap tops, so this is O(1): nothing was sorted.`,
          {
            states: odd ? { [`n${a.id}`]: 'found' } : { [`n${a.id}`]: 'found', [`n${b.id}`]: 'found' },
            median: out,
            vars: { ...vars, returns: out },
          },
        );
        return;
      }

      const num = op.num;
      const vars: Step['vars'] = { call, num };
      const first = !lo.length && !hi.length;

      // 1. In through lo.
      const item = { id: nextId++, value: num };
      const at = loHeap.push(lo, item);
      const tooBig = hi.length > 0 && num > hi[0].value;
      push(
        LINE.pushLo,
        `${call}: every new number goes into lo first${first ? `, stored as ${neg(num)}: heapq heaps are min-heaps, so negating puts lo's largest on top` : ''}. ${sift(at, lo.length, 'larger')}` +
          (tooBig ? ` For now lo holds ${num}, bigger than hi's smallest, ${hi[0].value}; the next two lines fix that.` : ''),
        { states: { [`n${item.id}`]: 'swap' }, vars },
      );

      // 2. lo's largest comes out...
      const x = loHeap.pop(lo);
      const why =
        x.id !== item.id
          ? `x = ${x.value}, lo's largest. ${num} stays in lo: ${x.value} is at least as big.`
          : lo.length
            ? `x = ${num}, the new number itself: it is bigger than everything already in lo.`
            : `x = ${num}, the new number itself: lo had nothing else.`;
      push(
        LINE.popLo,
        `heappop takes lo's top: ${why}` +
          (lo.length ? ` lo's last number refills the top and sinks back into order; lo's top is ${lo[0].value} now.` : ' lo is empty now.'),
        { loose: x, states: { [`n${x.id}`]: 'active' }, notes: { [`n${x.id}`]: 'x' }, vars: { ...vars, x: x.value } },
      );

      // 3. ...and goes to hi.
      const atHi = hiHeap.push(hi, x);
      push(
        LINE.pushHi,
        `Push ${x.value} into hi. ${sift(atHi, hi.length, 'smaller')}` +
          (lo.length ? ` Only lo's largest crossed over, so every number in lo is ≤ every number in hi again.` : ''),
        { states: { [`n${x.id}`]: 'swap' }, vars: { ...vars, x: x.value } },
      );

      // 4. Sizes.
      if (hi.length <= lo.length) {
        tape[current].out = 'null';
        push(
          LINE.sizes,
          `lo has ${lo.length}, hi has ${hi.length}: ${lo.length === hi.length ? 'the same size' : 'lo has the one extra'}, as wanted. Nothing to move back.`,
          { vars: { ...vars, x: x.value } },
        );
        return;
      }
      push(
        LINE.sizes,
        `hi has ${hi.length}, lo has ${lo.length}. lo must be the one holding an extra number, so hi's smallest moves back.`,
        { states: { [`n${hi[0].id}`]: 'compare' }, vars: { ...vars, x: x.value } },
      );
      const y = hiHeap.pop(hi);
      push(
        LINE.popHi,
        `heappop takes hi's top: y = ${y.value}, the smallest of the larger half.` +
          (hi.length ? ` hi's last number refills the top and sinks back into order; hi's top is ${hi[0].value} now.` : ' hi is empty now.'),
        { loose: y, states: { [`n${y.id}`]: 'active' }, notes: { [`n${y.id}`]: 'y' }, vars: { ...vars, x: x.value, y: y.value } },
      );
      const atLo = loHeap.push(lo, y);
      tape[current].out = 'null';
      push(
        LINE.backToLo,
        `Push ${y.value} into lo, as ${neg(y.value)}. Nothing in lo is bigger, so ${atLo === 0 ? 'it sifts up to the top' : 'it stops under an equal number, just as good a top'}. lo has ${lo.length}, hi has ${hi.length}: balanced.`,
        { states: { [`n${y.id}`]: 'swap' }, vars: { ...vars, x: x.value, y: y.value } },
      );
    });

    current = tape.length;
    push(
      LINE.done,
      `Done. Output: [${tape.map((t) => t.out).join(', ')}]. Each addNum did at most five heap pushes and pops, O(log n) each; each findMedian only read the tops, O(1).`,
    );

    const most = ops.filter((op) => op.name === 'add').length;
    for (const s of steps) Object.assign(s.view, { rows: Math.max(2, mostRows), most });
    return steps;
  },
};
