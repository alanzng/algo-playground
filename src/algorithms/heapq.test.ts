import { describe, expect, it } from 'vitest';
import { heapqBy } from './heapq';

type Pair = [number, number];
/** Python's < on tuples: field by field. */
const tupleLt = (a: Pair, b: Pair) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

describe('heapq', () => {
  it('heapifies numbers the way Python does', () => {
    const h = [9, 4, 7, 1, 8, 2, 6, 3, 5, 0, 4, 1];
    heapqBy<number>((a, b) => a < b).heapify(h);
    expect(h).toEqual([0, 1, 1, 3, 4, 2, 6, 9, 5, 8, 4, 7]);
  });

  it('heapifies, pops and pushes tuples the way Python does', () => {
    const q = heapqBy<Pair>(tupleLt);
    const h: Pair[] = [[5, 1], [1, 9], [3, 3], [1, 2], [8, 0], [3, 3], [0, 7], [2, 2], [1, 2], [6, 5]];
    q.heapify(h);
    expect(h).toEqual([[0, 7], [1, 2], [3, 3], [1, 2], [6, 5], [3, 3], [5, 1], [2, 2], [1, 9], [8, 0]]);
    expect([q.pop(h), q.pop(h), q.pop(h), q.pop(h)]).toEqual([[0, 7], [1, 2], [1, 2], [1, 9]]);
    q.push(h, [1, 1]);
    expect(h).toEqual([[1, 1], [5, 1], [2, 2], [8, 0], [6, 5], [3, 3], [3, 3]]);
  });
});
