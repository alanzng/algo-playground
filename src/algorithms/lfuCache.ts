import type { Algorithm, CellState, LfuView, Step } from '../core/types';
import { InputError, parseInteger } from '../core/parse';
import { callLabel, parseOps, type Op } from './cacheCalls';

interface Input {
  capacity: number;
  ops: Op[];
}

/** Buckets are columns and keys stack in them, so this keeps both to four. */
export const MAX_CAPACITY = 4;

const EXAMPLE = 'put 1 1, put 2 2, get 1, put 3 3, get 2, get 3, put 4 4, get 1, get 3, get 4';

const CODE = [
  'from collections import OrderedDict, defaultdict',
  '',
  'class LFUCache:',
  '    def __init__(self, capacity):',
  '        self.cap = capacity',
  '        self.nodes = {}  # key -> [value, freq]',
  '        self.buckets = defaultdict(OrderedDict)  # freq -> keys, oldest first',
  '        self.min_freq = 0',
  '',
  '    def _touch(self, key):  # one more use: up one bucket',
  '        f = self.nodes[key][1]',
  '        del self.buckets[f][key]',
  '        if not self.buckets[f]:',
  '            del self.buckets[f]',
  '            if self.min_freq == f:',
  '                self.min_freq = f + 1',
  '        self.nodes[key][1] = f + 1',
  '        self.buckets[f + 1][key] = None',
  '',
  '    def get(self, key):',
  '        if key not in self.nodes:',
  '            return -1',
  '        self._touch(key)',
  '        return self.nodes[key][0]',
  '',
  '    def put(self, key, value):',
  '        if key in self.nodes:',
  '            self.nodes[key][0] = value',
  '            self._touch(key)',
  '            return',
  '        if len(self.nodes) == self.cap:',
  '            old, _ = self.buckets[self.min_freq].popitem(last=False)',
  '            if not self.buckets[self.min_freq]:',
  '                del self.buckets[self.min_freq]',
  '            del self.nodes[old]',
  '        self.nodes[key] = [value, 1]',
  '        self.buckets[1][key] = None',
  '        self.min_freq = 1',
];

const LINE = {
  done: 3,
  init: 8,
  takeOut: 12,
  stillThere: 13,
  dropBucket: 14,
  raiseMin: 16,
  moveUp: 18,
  getCheck: 21,
  miss: 22,
  returnGet: 24,
  putCheck: 27,
  setValue: 28,
  returnPut: 30,
  full: 31,
  pop: 32,
  dropMinBucket: 34,
  delNode: 35,
  newNode: 36,
  addToOne: 37,
  minIsOne: 38,
};

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const list = (items: (string | number)[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

interface Frame {
  states?: Record<string, CellState>;
  notes?: Record<string, string>;
  loose?: LfuView['loose'];
  probe?: number;
  vars?: Step['vars'];
}

export const lfuCache: Algorithm<Input> = {
  id: 'lfu-cache',
  name: 'LFU Cache',
  category: 'Design',
  difficulty: 'Hard',
  complexity: { time: 'O(1) per call', space: 'O(capacity)' },
  summary:
    'A cache that, when full, throws out the key used the fewest times, and on a tie the one used least recently. Both get and put run in O(1).',
  idea: [
    'Every key counts its uses: a put, or a get that finds it. When the cache is full, the key with the fewest uses goes; on a tie, the one used least recently.',
    'Keep one bucket per count: an OrderedDict of the keys used exactly that many times, oldest first. An OrderedDict is a hash map plus a linked list, so taking out any key, or the oldest, is O(1).',
    'A use moves a key from the bucket for f to the end of the bucket for f + 1. So inside every bucket, keys stay in order of last use, and the front one is the tie-breaker.',
    'min_freq remembers the lowest count in use, so eviction never searches: pop the front of bucket min_freq. It only changes when a use empties that bucket (it becomes f + 1) or a new key arrives (it becomes 1).',
    'Compare with LRU Cache: that is the same idea with a single bucket, where only recency matters.',
  ],
  code: CODE,
  fields: [
    { key: 'capacity', label: 'Capacity', defaultValue: '2', hint: `1 to ${MAX_CAPACITY}` },
    {
      key: 'ops',
      label: 'Calls',
      defaultValue: EXAMPLE,
      hint: 'put KEY VALUE or get KEY, up to 20. LeetCode lines like lfu.put(1, 1); work too.',
      multiline: true,
      inputMode: 'text',
    },
  ],
  presets: [
    { label: 'LeetCode example 1', values: { capacity: '2', ops: EXAMPLE } },
    { label: 'Tie goes to the oldest', values: { capacity: '2', ops: 'put 1 1, put 2 2, put 3 3, get 1, get 2, get 3' } },
    {
      label: 'A popular key survives',
      values: { capacity: '2', ops: 'put 1 1, get 1, get 1, put 2 2, put 3 3, put 4 4, get 1' },
    },
    { label: 'Update counts as a use', values: { capacity: '2', ops: 'put 1 1, put 2 2, put 1 10, put 3 3, get 2, get 1' } },
  ],
  legend: {
    compare: 'Looked up',
    active: 'In hand, between buckets',
    swap: 'Just added or changed',
    found: 'Returned',
    dim: 'Missing or evicted',
  },
  parse: (raw) => {
    const capacity = parseInteger(raw.capacity, 'capacity', 'Capacity');
    if (capacity < 1 || capacity > MAX_CAPACITY)
      throw new InputError(`Capacity must be from 1 to ${MAX_CAPACITY}, so the buckets fit on screen.`, 'capacity');
    return { capacity, ops: parseOps(raw.ops) };
  },
  run: ({ capacity, ops }) => {
    const steps: Step[] = [];
    /** key → [value, freq], in Python dict order. */
    const nodes = new Map<number, { value: number; freq: number }>();
    /** freq → keys, oldest first. A bucket is deleted when the code deletes it, so it can be empty for a step. */
    const buckets = new Map<number, number[]>();
    let minFreq = 0;
    const tape: LfuView['tape'] = [{ label: `LFUCache(${capacity})` }, ...ops.map((op) => ({ label: callLabel(op) }))];
    let current = 0;
    const evicted = new Set<number>();

    const bucketText = () =>
      [...buckets.keys()]
        .sort((a, b) => a - b)
        .map((f) => `${f}: [${buckets.get(f)!.join(', ')}]`)
        .join('  ') || 'none';

    const push = (line: number, caption: string, f: Frame = {}) => {
      steps.push({
        view: {
          kind: 'lfu',
          capacity,
          tape: tape.map((t) => ({ ...t })),
          current,
          nodes: [...nodes].map(([key, n]) => ({ key, ...n })),
          probe: f.probe,
          buckets: [...buckets.keys()].sort((a, b) => a - b).map((freq) => ({ freq, keys: [...buckets.get(freq)!] })),
          minFreq,
          loose: f.loose,
          states: f.states ?? {},
          notes: f.notes ?? {},
        },
        line,
        caption,
        vars: { ...f.vars, min_freq: minFreq, 'len(nodes)': nodes.size, capacity, buckets: bucketText() },
      });
    };

    /** _touch(key): one more use moves the key from bucket f to the end of bucket f + 1. */
    const touch = (key: number, vars: Step['vars']) => {
      const node = nodes.get(key)!;
      const f = node.freq;
      const inHand = (states: Record<string, CellState> = { [`n${key}`]: 'active' }) => ({
        loose: { key, value: node.value, freq: f },
        states,
        notes: { [`n${key}`]: 'in hand' },
        vars: { ...vars, f },
      });

      const bucket = buckets.get(f)!;
      bucket.splice(bucket.indexOf(key), 1);
      push(
        LINE.takeOut,
        `One more use moves key ${key} from bucket ${f} up to bucket ${f + 1}. First take it out of bucket ${f}: an OrderedDict deletes any key in O(1).`,
        inHand(),
      );
      if (bucket.length) {
        push(LINE.stillThere, `Bucket ${f} still holds ${bucket.length === 1 ? 'key' : 'keys'} ${list(bucket)}, so it stays, and min_freq stays ${minFreq}.`, inHand());
      } else {
        buckets.delete(f);
        push(LINE.dropBucket, `Bucket ${f} is empty now, so delete it.`, inHand());
        if (minFreq === f) {
          minFreq = f + 1;
          push(
            LINE.raiseMin,
            `${f} was min_freq, the fewest uses of any key. Nothing is left at ${f}, and key ${key} is about to land at ${f + 1}, so min_freq = ${f + 1}.`,
            inHand(),
          );
        }
      }
      node.freq = f + 1;
      const next = buckets.get(f + 1) ?? [];
      buckets.set(f + 1, [...next, key]);
      push(
        LINE.moveUp,
        `Key ${key} has now been used ${times(f + 1)}. Add it to the end of bucket ${f + 1}: the newest there, so the last of that bucket to be evicted.`,
        { states: { [`n${key}`]: 'swap', [`m${key}`]: 'swap' }, vars: { ...vars, f } },
      );
    };

    tape[0].out = 'null';
    push(
      LINE.init,
      `LFUCache(${capacity}): no keys yet. Each key will sit in the bucket for how many times it has been used, and min_freq tracks the lowest bucket in use: that is where eviction looks.`,
    );

    ops.forEach((op, i) => {
      current = i + 1;
      const call = tape[current].label;
      const k = op.key;
      const vars: Step['vars'] = { call, key: k, ...(op.name === 'put' ? { value: op.value } : {}) };

      if (op.name === 'get') {
        const node = nodes.get(k);
        if (!node) {
          const why = evicted.has(k) ? 'it was evicted earlier' : 'it was never put';
          push(LINE.getCheck, `${call}: ${k} is not in the cache: ${why}.`, { probe: k, states: { [`m${k}`]: 'dim' }, vars });
          tape[current].out = '-1';
          push(LINE.miss, 'Return -1. A miss is not a use, so no count changes.', {
            probe: k,
            states: { [`m${k}`]: 'dim' },
            vars: { ...vars, returns: -1 },
          });
          return;
        }
        push(LINE.getCheck, `${call}: ${k} is in the cache, used ${times(node.freq)} so far. This get is one more use.`, {
          states: { [`m${k}`]: 'compare', [`n${k}`]: 'compare' },
          vars,
        });
        touch(k, vars);
        tape[current].out = String(node.value);
        push(LINE.returnGet, `Return ${node.value}.`, { states: { [`n${k}`]: 'found' }, vars: { ...vars, returns: node.value } });
        return;
      }

      const v = op.value;
      const node = nodes.get(k);
      if (node) {
        push(
          LINE.putCheck,
          `${call}: ${k} is already in the cache (value ${node.value}, used ${times(node.freq)}). Updating it counts as a use too.`,
          { states: { [`m${k}`]: 'compare', [`n${k}`]: 'compare' }, vars },
        );
        node.value = v;
        push(LINE.setValue, `Set its value to ${v}. No eviction: the number of keys does not change.`, {
          states: { [`m${k}`]: 'swap', [`n${k}`]: 'swap' },
          vars,
        });
        touch(k, vars);
        tape[current].out = 'null';
        push(LINE.returnPut, `Done: ${k} now holds ${v} and has been used ${times(node.freq)}.`, { vars });
        return;
      }

      push(LINE.putCheck, `${call}: ${k} is not in the cache, so this adds a new key.`, {
        probe: k,
        states: { [`m${k}`]: 'dim' },
        vars,
      });

      if (nodes.size < capacity) {
        push(LINE.full, `len(nodes) is ${nodes.size}, capacity ${capacity}: there is room for ${k}, so nothing is evicted.`, {
          probe: k,
          states: { [`m${k}`]: 'dim' },
          vars,
        });
      } else {
        const bucket = buckets.get(minFreq)!;
        const victim = bucket[0];
        const why =
          bucket.length > 1
            ? `Keys ${list(bucket)} tie, each used ${times(minFreq)}. The bucket keeps them oldest first, so ${victim}, the least recently used, goes.`
            : `Only key ${victim} has been used as few as ${times(minFreq)}, so it goes.`;
        push(LINE.full, `The cache is full, so make room first. Eviction looks only at bucket min_freq = ${minFreq}. ${why}`, {
          probe: k,
          states: { [`m${k}`]: 'dim', [`n${victim}`]: 'compare' },
          notes: { [`n${victim}`]: 'next out' },
          vars: { ...vars, old: victim },
        });
        const value = nodes.get(victim)!.value;
        const out = { loose: { key: victim, value, freq: minFreq }, notes: { [`n${victim}`]: 'popped' } };
        bucket.shift();
        push(LINE.pop, `popitem(last=False) takes key ${victim} off the front of bucket ${minFreq}: O(1), no searching.`, {
          ...out,
          states: { [`n${victim}`]: 'dim' },
          vars: { ...vars, old: victim },
        });
        if (!bucket.length) {
          buckets.delete(minFreq);
          push(LINE.dropMinBucket, `Bucket ${minFreq} is empty now, so delete it.`, {
            ...out,
            states: { [`n${victim}`]: 'dim' },
            vars: { ...vars, old: victim },
          });
        }
        nodes.delete(victim);
        evicted.add(victim);
        push(LINE.delNode, `del nodes[${victim}]: key ${victim} is evicted.`, {
          ...out,
          notes: { [`n${victim}`]: 'evicted' },
          states: { [`n${victim}`]: 'dim' },
          vars: { ...vars, old: victim },
        });
      }

      nodes.set(k, { value: v, freq: 1 });
      push(LINE.newNode, `nodes[${k}] = [${v}, 1]: a new key has been used once.`, {
        loose: { key: k, value: v, freq: 1 },
        states: { [`m${k}`]: 'swap', [`n${k}`]: 'active' },
        notes: { [`n${k}`]: 'new' },
        vars,
      });
      buckets.set(1, [...(buckets.get(1) ?? []), k]);
      push(LINE.addToOne, `Add key ${k} to the end of bucket 1, as its newest key.`, { states: { [`n${k}`]: 'swap' }, vars });
      const was = minFreq;
      minFreq = 1;
      tape[current].out = 'null';
      push(
        LINE.minIsOne,
        was === 1
          ? 'min_freq = 1 (it already was): nothing can have fewer uses than a key just added.'
          : `min_freq = 1 (it was ${was}): nothing can have fewer uses than a key just added.`,
        { vars },
      );
    });

    current = tape.length;
    push(
      LINE.done,
      `Done. Output: [${tape.map((t) => t.out).join(', ')}]. Each call touched one key and at most two buckets, never a scan: O(1) each.`,
    );
    return steps;
  },
};
