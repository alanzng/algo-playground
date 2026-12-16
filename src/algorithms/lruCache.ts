import type { Algorithm, CellState, LruView, Step } from '../core/types';
import { InputError, parseInteger } from '../core/parse';

export type Op = { name: 'get'; key: number } | { name: 'put'; key: number; value: number };

interface Input {
  capacity: number;
  ops: Op[];
}

export const MAX_CAPACITY = 5;
export const MAX_OPS = 20;
const MAX_NUMBER = 999;

const EXAMPLE = 'put 1 1, put 2 2, get 1, put 3 3, get 2, put 4 4, get 1, get 3, get 4';
const HELP = 'Each call is get KEY or put KEY VALUE, e.g. put 1 1, get 1.';

/**
 * Read calls written as "put 1 1, get 1", "put(1, 1); get(1)" or lines pasted
 * from LeetCode's explanation ("lRUCache.put(1, 1); // cache is {1=1}").
 */
export function parseOps(text: string): Op[] {
  const field = 'ops';
  const chunks = text
    .replace(/\/\/.*$/gm, '') // comments
    .replace(/\(([^)]*)\)/g, (_, args: string) => ` ${args.replace(/,/g, ' ')} `) // put(1, 1) → put 1 1
    .split(/[,;\n]/)
    .map((c) => c.trim().replace(/^[A-Za-z_]\w*\./, '')) // lRUCache.put → put
    .filter((c) => c !== '');
  if (chunks.length === 0) throw new InputError(`Calls is empty. ${HELP}`, field);
  if (chunks.length > MAX_OPS) throw new InputError(`That is ${chunks.length} calls. Keep it to ${MAX_OPS}.`, field);

  return chunks.map((chunk) => {
    const shown = chunk.replace(/\s+/g, ' ');
    if (/lrucache/i.test(chunk))
      throw new InputError('Set the capacity in its own field, and list only get and put calls here.', field);
    const [word, ...args] = chunk.split(/\s+/);
    const name = word.toLowerCase();
    if ((name !== 'get' && name !== 'put') || args.some((a) => !/^-?\d+$/.test(a)))
      throw new InputError(`Can't read "${shown}". ${HELP}`, field);
    const nums = args.map(Number);
    for (const n of nums)
      if (n < 0 || n > MAX_NUMBER)
        throw new InputError(`Keep keys and values from 0 to ${MAX_NUMBER} ("${shown}" has ${n}).`, field);
    if (name === 'get') {
      if (nums.length !== 1) throw new InputError(`get takes one key: "${shown}".`, field);
      return { name, key: nums[0] };
    }
    if (nums.length !== 2) throw new InputError(`put needs a key and a value: "${shown}".`, field);
    return { name, key: nums[0], value: nums[1] };
  });
}

const CODE = [
  'class Node:',
  '    def __init__(self, key, val):',
  '        self.key, self.val = key, val',
  '        self.prev = self.next = None',
  '',
  'class LRUCache:',
  '    def __init__(self, capacity):',
  '        self.cap = capacity',
  '        self.map = {}  # key -> node',
  '        self.head, self.tail = Node(0, 0), Node(0, 0)',
  '        self.head.next, self.tail.prev = self.tail, self.head',
  '',
  '    def _remove(self, node):  # O(1): it knows both neighbours',
  '        node.prev.next, node.next.prev = node.next, node.prev',
  '',
  '    def _add_front(self, node):  # right after head = most recent',
  '        node.prev, node.next = self.head, self.head.next',
  '        self.head.next.prev = node',
  '        self.head.next = node',
  '',
  '    def get(self, key):',
  '        if key not in self.map:',
  '            return -1',
  '        node = self.map[key]',
  '        self._remove(node)',
  '        self._add_front(node)',
  '        return node.val',
  '',
  '    def put(self, key, value):',
  '        if key in self.map:',
  '            self._remove(self.map[key])',
  '        node = Node(key, value)',
  '        self.map[key] = node',
  '        self._add_front(node)',
  '        if len(self.map) > self.cap:',
  '            lru = self.tail.prev',
  '            self._remove(lru)',
  '            del self.map[lru.key]',
];

const LINE = {
  done: 6,
  init: 11,
  getCheck: 22,
  miss: 23,
  unlinkGet: 25,
  frontGet: 26,
  returnGet: 27,
  putCheck: 30,
  unlinkPut: 31,
  newNode: 32,
  setMap: 33,
  frontPut: 34,
  sizeCheck: 35,
  pickLru: 36,
  unlinkLru: 37,
  delMap: 38,
};

const label = (op: Op) => (op.name === 'get' ? `get(${op.key})` : `put(${op.key}, ${op.value})`);

interface Frame {
  states?: Record<string, CellState>;
  notes?: Record<string, string>;
  loose?: LruView['loose'];
  probe?: number;
  vars?: Step['vars'];
}

export const lruCache: Algorithm<Input> = {
  id: 'lru-cache',
  name: 'LRU Cache',
  category: 'Design',
  difficulty: 'Medium',
  complexity: { time: 'O(1) per call', space: 'O(capacity)' },
  summary: 'A cache that holds a fixed number of keys and, when full, throws out the one used least recently. Both get and put run in O(1).',
  idea: [
    'Two structures share the work. A hash map finds a key\'s node in O(1). A doubly linked list keeps the nodes in order of use: most recent right after head, least recent right before tail.',
    'get or put on a key "uses" it: unlink its node and relink it right after head. Each node knows both neighbours, so unlinking is just two pointer changes.',
    'When a put makes the map one too big, the node just before tail is the least recently used. Unlink it and delete its key from the map; that is why each node stores its key.',
    'head and tail are dummy nodes that never move, so linking and unlinking never have to check for an empty list.',
    'Neither half works alone: a list alone needs O(n) to find a key, and a map alone cannot tell which key is oldest.',
  ],
  code: CODE,
  fields: [
    { key: 'capacity', label: 'Capacity', defaultValue: '2', hint: '1 to 5' },
    {
      key: 'ops',
      label: 'Calls',
      defaultValue: EXAMPLE,
      hint: `put KEY VALUE or get KEY, up to ${MAX_OPS}. LeetCode lines like lRUCache.put(1, 1); work too.`,
      multiline: true,
      inputMode: 'text',
    },
  ],
  presets: [
    { label: 'LeetCode example 1', values: { capacity: '2', ops: EXAMPLE } },
    { label: 'Update a key', values: { capacity: '2', ops: 'put 1 1, put 2 2, put 1 10, put 3 3, get 2, get 1' } },
    { label: 'Capacity 1', values: { capacity: '1', ops: 'put 2 1, get 2, put 3 2, get 2, get 3' } },
    {
      label: 'Reads keep a key alive',
      values: { capacity: '3', ops: 'put 1 1, put 2 2, put 3 3, get 1, put 4 4, get 1, put 5 5, get 2, get 3, get 1' },
    },
  ],
  legend: {
    compare: 'Looked up',
    active: 'Unlinked, in hand',
    swap: 'Just linked or added',
    found: 'Returned',
    dim: 'Missing or evicted',
  },
  parse: (raw) => {
    const capacity = parseInteger(raw.capacity, 'capacity', 'Capacity');
    if (capacity < 1 || capacity > MAX_CAPACITY)
      throw new InputError(`Capacity must be from 1 to ${MAX_CAPACITY}, so the list fits on screen.`, 'capacity');
    return { capacity, ops: parseOps(raw.ops) };
  },
  run: ({ capacity, ops }) => {
    const steps: Step[] = [];
    /** key → value of its node, in Python dict order. */
    const map = new Map<number, number>();
    /** Linked nodes, head side first. */
    let list: { key: number; value: number }[] = [];
    const tape: LruView['tape'] = [{ label: `LRUCache(${capacity})` }, ...ops.map((op) => ({ label: label(op) }))];
    let current = 0;
    /** The call that last used each key, for saying why a key is the LRU one. */
    const lastUsed = new Map<number, string>();
    const evicted = new Set<number>();

    const order = () => (list.length ? list.map((n) => n.key).join(', ') : 'empty');
    const slotOf = (key: number) => list.findIndex((n) => n.key === key) + 1;
    const name = (slot: number) => (slot === 0 ? 'head' : slot > list.length ? 'tail' : `node ${list[slot - 1].key}`);

    const push = (line: number, caption: string, f: Frame = {}) => {
      steps.push({
        view: {
          kind: 'lru',
          capacity,
          tape: tape.map((t) => ({ ...t })),
          current,
          map: [...map.keys()],
          probe: f.probe,
          list: list.map((n) => ({ ...n })),
          loose: f.loose,
          states: f.states ?? {},
          notes: f.notes ?? {},
        },
        line,
        caption,
        vars: { ...f.vars, 'len(map)': map.size, capacity, 'list (recent → old)': order() },
      });
    };

    /** Take a node out of the list; it floats above the slot it left. */
    const unlink = (key: number) => {
      const at = slotOf(key);
      const node = list[at - 1];
      list = list.filter((n) => n.key !== key);
      return { ...node, at, before: name(at - 1), after: name(at) };
    };

    tape[0].out = 'null';
    push(
      LINE.init,
      `LRUCache(${capacity}): an empty map and an empty list. head and tail are dummy nodes, so linking and unlinking never have to special-case an empty list.`,
    );

    ops.forEach((op, i) => {
      current = i + 1;
      const call = tape[current].label;
      const k = op.key;
      const vars: Step['vars'] = { call, key: k, ...(op.name === 'put' ? { value: op.value } : {}) };

      if (op.name === 'get') {
        if (!map.has(k)) {
          const why = evicted.has(k) ? 'it was evicted earlier' : 'it was never put';
          push(LINE.getCheck, `${call}: ${k} is not in the map: ${why}.`, { probe: k, states: { [`m${k}`]: 'dim' }, vars });
          tape[current].out = '-1';
          push(LINE.miss, 'Return -1. A miss uses nothing, so the list order stays as it was.', {
            probe: k,
            states: { [`m${k}`]: 'dim' },
            vars: { ...vars, returns: -1 },
          });
          return;
        }
        const wasFirst = slotOf(k) === 1;
        push(
          LINE.getCheck,
          `${call}: ${k} is in the map, which points straight at its node. No walking the list, so finding it is O(1).`,
          { states: { [`m${k}`]: 'compare', [`n${k}`]: 'compare' }, vars },
        );
        const node = unlink(k);
        push(
          LINE.unlinkGet,
          `Unlink node ${k}: ${node.before} and ${node.after} now point at each other. Two pointer changes, because the node knows both neighbours.`,
          { loose: { key: k, value: node.value, at: node.at }, states: { [`n${k}`]: 'active' }, notes: { [`n${k}`]: 'unlinked' }, vars },
        );
        list = [{ key: k, value: node.value }, ...list];
        lastUsed.set(k, call);
        push(
          LINE.frontGet,
          `Link node ${k} right after head: it is now the most recently used.` +
            (wasFirst ? ' It was already first; the code does not bother to check.' : ''),
          { states: { [`n${k}`]: 'swap' }, notes: { [`n${k}`]: 'most recent' }, vars },
        );
        tape[current].out = String(node.value);
        push(LINE.returnGet, `Return ${node.value}.`, { states: { [`n${k}`]: 'found' }, vars: { ...vars, returns: node.value } });
        return;
      }

      const v = op.value;
      if (map.has(k)) {
        const old = map.get(k)!;
        push(
          LINE.putCheck,
          `${call}: ${k} is already in the map, with value ${old}. Its value changes, and it becomes the most recently used.`,
          { states: { [`m${k}`]: 'compare', [`n${k}`]: 'compare' }, vars },
        );
        const node = unlink(k);
        push(LINE.unlinkPut, `Unlink the old node for ${k}: ${node.before} and ${node.after} now point at each other.`, {
          loose: { key: k, value: old, at: node.at },
          states: { [`n${k}`]: 'active' },
          notes: { [`n${k}`]: 'old' },
          vars,
        });
      } else {
        push(LINE.putCheck, `${call}: ${k} is not in the map, so this adds a new key.`, {
          probe: k,
          states: { [`m${k}`]: 'dim' },
          vars,
        });
      }

      push(LINE.newNode, `Make a node (${k}, ${v}). It keeps its key as well as its value: if it is ever evicted, that key says which map entry to delete.`, {
        loose: { key: k, value: v, at: 1 },
        states: { [`n${k}`]: 'active' },
        notes: { [`n${k}`]: 'new' },
        vars,
      });
      const isNew = !map.has(k);
      map.set(k, v);
      push(
        LINE.setMap,
        isNew ? `map[${k}] = node: from now on, finding ${k} takes one lookup.` : `map[${k}] now points at the new node.`,
        { loose: { key: k, value: v, at: 1 }, states: { [`m${k}`]: 'swap', [`n${k}`]: 'active' }, notes: { [`n${k}`]: 'new' }, vars },
      );
      list = [{ key: k, value: v }, ...list];
      lastUsed.set(k, call);
      push(LINE.frontPut, `Link the node right after head: ${k} is now the most recently used.`, {
        states: { [`n${k}`]: 'swap' },
        notes: { [`n${k}`]: 'most recent' },
        vars,
      });

      if (map.size <= capacity) {
        tape[current].out = 'null';
        push(LINE.sizeCheck, `len(map) is ${map.size}, capacity is ${capacity}: nothing to evict.`, { vars });
        return;
      }
      push(LINE.sizeCheck, `len(map) is ${map.size}, one more than the capacity ${capacity}: one key has to go.`, { vars });
      const lru = list[list.length - 1];
      push(
        LINE.pickLru,
        `lru = tail.prev, node ${lru.key}. The least recently used node always sits just before tail: ${lru.key} was last used by ${lastUsed.get(lru.key)}.`,
        { states: { [`n${lru.key}`]: 'compare' }, notes: { [`n${lru.key}`]: 'LRU' }, vars: { ...vars, lru: lru.key } },
      );
      const gone = unlink(lru.key);
      push(LINE.unlinkLru, `Unlink node ${lru.key}: ${gone.before} and tail now point at each other.`, {
        loose: { key: lru.key, value: lru.value, at: gone.at },
        states: { [`n${lru.key}`]: 'active' },
        notes: { [`n${lru.key}`]: 'unlinked' },
        vars: { ...vars, lru: lru.key },
      });
      map.delete(lru.key);
      evicted.add(lru.key);
      tape[current].out = 'null';
      push(LINE.delMap, `del map[${lru.key}]: key ${lru.key} is evicted. The cache is back to ${capacity} key${capacity === 1 ? '' : 's'}.`, {
        loose: { key: lru.key, value: lru.value, at: gone.at },
        states: { [`n${lru.key}`]: 'dim' },
        notes: { [`n${lru.key}`]: 'evicted' },
        vars: { ...vars, lru: lru.key },
      });
    });

    current = tape.length;
    push(
      LINE.done,
      `Done. Output: [${tape.map((t) => t.out).join(', ')}]. Every call was one map lookup plus a few pointer changes, never a scan: O(1) each.`,
    );
    return steps;
  },
};
