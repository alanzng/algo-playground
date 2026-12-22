/** Python's repr of a float: 2.0, 1.5, -0.5. */
export const pyFloat = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));

/** The tree row of heap index i: 0 for the root. */
export const depth = (i: number) => Math.floor(Math.log2(i + 1));
/** Tree rows a heap of n items needs. */
export const treeRows = (n: number) => (n === 0 ? 0 : depth(n - 1) + 1);

export interface Item {
  id: number;
  value: number;
}

/**
 * Python's heapq on any items, ordered by `lt` (Python's `<` on them: plain
 * numbers, or tuples compared field by field). Same moves as CPython's, so
 * the lists match real Python's.
 */
export function heapqBy<T>(lt: (a: T, b: T) => boolean) {
  /** Move h[pos] up towards `start` while it beats its parent; return where it stops. */
  const siftdown = (h: T[], start: number, pos: number) => {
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
  const siftup = (h: T[], pos: number) => {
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
    push(h: T[], item: T) {
      h.push(item);
      return siftdown(h, 0, h.length - 1);
    },
    pop(h: T[]): T {
      const last = h.pop()!;
      if (!h.length) return last;
      const top = h[0];
      h[0] = last;
      siftup(h, 0);
      return top;
    },
    /** heapify, in place: sift down every parent, last one first. */
    heapify(h: T[]) {
      for (let i = (h.length >> 1) - 1; i >= 0; i--) siftup(h, i);
    },
  };
}

/** heapq on items ordered by a number (lo stores -num, so its key is -value). */
export const heapq = (key: (it: Item) => number) => heapqBy<Item>((a, b) => key(a) < key(b));
