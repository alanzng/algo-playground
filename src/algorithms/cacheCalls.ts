import { InputError } from '../core/parse';

/** One call on a cache (LRU, LFU): get a key, or put a key and value. */
export type Op = { name: 'get'; key: number } | { name: 'put'; key: number; value: number };

export const MAX_OPS = 20;
const MAX_NUMBER = 999;
const HELP = 'Each call is get KEY or put KEY VALUE, e.g. put 1 1, get 1.';

export const callLabel = (op: Op) => (op.name === 'get' ? `get(${op.key})` : `put(${op.key}, ${op.value})`);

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
    // The constructor line, e.g. "LFUCache lfu = new LFUCache(2)".
    if (/cache/i.test(chunk))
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
