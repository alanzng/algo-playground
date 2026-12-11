import { describe, expect, it } from 'vitest';
import { makeRng } from '../core/random';
import { BTREE_MAX_KEYS, BTree } from './btreeModel';

describe('btree model', () => {
  it('stays sorted, balanced and within 3 keys per node after random puts and deletes', () => {
    const rng = makeRng(42);
    const t = new BTree();
    const ref = new Set<number>();
    for (let i = 0; i < 200; i++) {
      const k = rng.randrange(100);
      if (rng.randrange(3) === 0) {
        t.delete(k);
        ref.delete(k);
      } else {
        t.put(k);
        ref.add(k);
      }
      expect(t.keys()).toEqual([...ref].sort((a, b) => a - b));
      const levels = t.levels();
      for (const level of levels) for (const n of level) expect(n.keys.length).toBeLessThanOrEqual(BTREE_MAX_KEYS);
      expect(new Set(t.leafDepths())).toEqual(new Set([levels.length - 1]));
      expect(t.leafChain()).toEqual(levels[levels.length - 1].map((n) => n.id));
      expect(t.costs().liveKeys).toBe(ref.size);
    }
  });

  it('page writes in the counters match the written ids in the events, with no duplicates per put', () => {
    const t = new BTree();
    const rng = makeRng(7);
    const keys = [...Array.from({ length: 30 }, (_, i) => i + 1), ...Array.from({ length: 60 }, () => rng.randrange(100))];
    let maxLevels = 0;
    for (const k of keys) {
      const before = t.costs().pagesWritten;
      const ev = t.put(k);
      const ids = ev.flatMap((e) => e.written);
      expect(t.costs().pagesWritten - before).toBe(ids.length);
      expect(new Set(ids).size).toBe(ids.length);
      maxLevels = Math.max(maxLevels, t.levels().length);
    }
    expect(maxLevels).toBeGreaterThanOrEqual(3);
  });

  it('a put into a non-full leaf reads 1 page and writes 1 page', () => {
    const t = new BTree();
    t.put(5);
    const before = t.costs();
    t.put(7);
    expect(t.costs().pagesRead - before.pagesRead).toBe(1);
    expect(t.costs().pagesWritten - before.pagesWritten).toBe(1);
  });

  it('overwriting an existing key rewrites the leaf in place', () => {
    const t = new BTree();
    t.put(5);
    const before = t.costs();
    const ev = t.put(5);
    expect(ev.map((e) => e.kind)).toEqual(['overwrite']);
    expect(t.costs().pagesWritten - before.pagesWritten).toBe(1);
    expect(t.costs().liveKeys).toBe(1);
  });

  it('the 4th key splits the leaf 2 + 2 and writes left, right and the new root', () => {
    const t = new BTree();
    [1, 2, 3].forEach((k) => t.put(k));
    const ev = t.put(4);
    expect(ev.map((e) => e.kind)).toEqual(['insert', 'split']);
    expect(ev[1].promoted).toBe(3);
    expect(t.levels().map((l) => l.map((n) => n.keys))).toEqual([[[3]], [[1, 2], [3, 4]]]);
    expect(ev[1].written).toHaveLength(3);
  });

  it('an inner node split keeps 2 keys left, pushes the 3rd up and keeps 1 right', () => {
    const t = new BTree();
    for (let k = 1; k <= 9; k++) t.put(k);
    // leaves [1,2][3,4][5,6][7,8,9]; root keys [3,5,7]
    expect(t.levels().map((l) => l.map((n) => n.keys))).toEqual([[[3, 5, 7]], [[1, 2], [3, 4], [5, 6], [7, 8, 9]]]);
    const ev = t.put(10);
    expect(ev.map((e) => e.kind)).toEqual(['insert', 'split', 'split']);
    expect(ev[2].promoted).toBe(7);
    expect(t.levels().map((l) => l.map((n) => n.keys))).toEqual([
      [[7]],
      [[3, 5], [9]],
      [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10]],
    ]);
    // leaf split writes left+right only; inner split writes left, right, new root
    expect(ev[1].written).toHaveLength(2);
    expect(ev[2].written).toHaveLength(3);
  });

  it('a get always reads exactly 1 page, found or not', () => {
    const t = new BTree();
    for (let k = 1; k <= 10; k++) t.put(k);
    let c = t.costs();
    const found = t.get(5);
    expect(found[0].found).toBe(true);
    expect(t.costs().getReads - c.getReads).toBe(1);
    c = t.costs();
    const absent = t.get(55);
    expect(absent[0].found).toBe(false);
    expect(t.costs().getReads - c.getReads).toBe(1);
    expect(t.costs().gets).toBe(2);
    expect(t.costs().pagesWritten - c.pagesWritten).toBe(0);
  });

  it('a scan reads the first leaf and follows links until past the end', () => {
    const t = new BTree();
    for (let k = 1; k <= 9; k++) t.put(k);
    const c = t.costs();
    const ev = t.scan(3, 6);
    expect(ev[0].keys).toEqual([3, 4, 5, 6]);
    expect(ev[0].read).toHaveLength(2);
    expect(t.costs().scanReads - c.scanReads).toBe(2);
    expect(t.costs().pagesRead - c.pagesRead).toBe(2);
    expect(t.costs().scans).toBe(1);
  });

  it('a scan stops at the end of the leaf chain', () => {
    const t = new BTree();
    for (let k = 1; k <= 9; k++) t.put(k);
    const ev = t.scan(8, 50);
    expect(ev[0].keys).toEqual([8, 9]);
    expect(ev[0].read).toHaveLength(1);
  });

  it('a scan with nothing in range returns no keys and reads 1 leaf', () => {
    const t = new BTree();
    [1, 2, 3].forEach((k) => t.put(k));
    const ev = t.scan(10, 20);
    expect(ev[0].keys).toEqual([]);
    expect(ev[0].read).toHaveLength(1);
  });

  it('deleting a missing key reads the leaf and writes nothing', () => {
    const t = new BTree();
    [1, 2, 3].forEach((k) => t.put(k));
    const c = t.costs();
    const ev = t.delete(99);
    expect(ev.map((e) => e.kind)).toEqual(['missing']);
    expect(t.costs().pagesRead - c.pagesRead).toBe(1);
    expect(t.costs().pagesWritten - c.pagesWritten).toBe(0);
    expect(t.costs().writes - c.writes).toBe(1);
  });

  it('deleting a present key rewrites its leaf and leaves an empty leaf in place', () => {
    const t = new BTree();
    [1, 2, 3, 4].forEach((k) => t.put(k));
    const c = t.costs();
    t.delete(1);
    t.delete(2);
    expect(t.costs().pagesWritten - c.pagesWritten).toBe(2);
    expect(t.levels()[1].map((n) => n.keys)).toEqual([[], [3, 4]]);
    expect(t.keys()).toEqual([3, 4]);
  });

  it('slotsOnDisk counts inner pages too', () => {
    const t = new BTree();
    [1, 2, 3, 4].forEach((k) => t.put(k));
    expect(t.costs().slotsOnDisk).toBe(9);
  });
});
