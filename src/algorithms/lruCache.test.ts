import { describe, expect, it } from 'vitest';
import { lruCache } from './lruCache';
import { parseOps, type Op } from './cacheCalls';
import { makeRng } from '../core/random';
import type { LruView, Step } from '../core/types';

const run = (capacity: string, ops: string) => lruCache.run(lruCache.parse({ capacity, ops }));
const viewOf = (s: Step) => s.view as LruView;
const last = (steps: Step[]) => viewOf(steps[steps.length - 1]);
const outputs = (steps: Step[]) => last(steps).tape.map((t) => t.out);

/** The textbook answer, using a JS Map's insertion order as recency (oldest first). */
function reference(capacity: number, ops: Op[]) {
  const cache = new Map<number, number>();
  const out: string[] = ['null'];
  for (const op of ops) {
    if (op.name === 'get') {
      if (!cache.has(op.key)) {
        out.push('-1');
        continue;
      }
      const v = cache.get(op.key)!;
      cache.delete(op.key);
      cache.set(op.key, v);
      out.push(String(v));
    } else {
      cache.delete(op.key);
      cache.set(op.key, op.value);
      if (cache.size > capacity) cache.delete(cache.keys().next().value!);
      out.push('null');
    }
  }
  // Most recent first, like the list from head to tail.
  return { out, order: [...cache].reverse().map(([key, value]) => ({ key, value })) };
}

describe('LRU cache', () => {
  it('matches LeetCode example 1', () => {
    const steps = run('2', 'put 1 1, put 2 2, get 1, put 3 3, get 2, put 4 4, get 1, get 3, get 4');
    expect(outputs(steps)).toEqual(['null', 'null', 'null', '1', 'null', '-1', 'null', '-1', '3', '4']);
    expect(last(steps).list).toEqual([
      { key: 4, value: 4 },
      { key: 3, value: 3 },
    ]);
  });

  it('updating a key changes its value and makes it the most recent', () => {
    const steps = run('2', 'put 1 1, put 2 2, put 1 10, put 3 3, get 2, get 1');
    expect(outputs(steps)).toEqual(['null', 'null', 'null', 'null', 'null', '-1', '10']);
  });

  it('agrees with a reference cache on random calls', () => {
    const rng = makeRng(146);
    for (let trial = 0; trial < 300; trial++) {
      const capacity = 1 + rng.randrange(5);
      const ops: Op[] = Array.from({ length: 1 + rng.randrange(20) }, () =>
        rng.randrange(2)
          ? { name: 'get', key: rng.randrange(7) }
          : { name: 'put', key: rng.randrange(7), value: rng.randrange(100) },
      );
      const steps = lruCache.run({ capacity, ops });
      const want = reference(capacity, ops);
      expect(outputs(steps)).toEqual(want.out);
      expect(last(steps).list).toEqual(want.order);
    }
  });

  it('keeps the map and the list in step at every frame', () => {
    const rng = makeRng(7);
    for (let trial = 0; trial < 100; trial++) {
      const capacity = 1 + rng.randrange(5);
      const ops: Op[] = Array.from({ length: 20 }, () =>
        rng.randrange(2)
          ? { name: 'get', key: rng.randrange(8) }
          : { name: 'put', key: rng.randrange(8), value: rng.randrange(100) },
      );
      for (const s of lruCache.run({ capacity, ops })) {
        const v = viewOf(s);
        const listKeys = v.list.map((n) => n.key);
        // Never more than one node over capacity, and only mid-put.
        expect(v.list.length).toBeLessThanOrEqual(capacity + 1);
        expect(new Set(listKeys).size).toBe(listKeys.length);
        // Every linked node is in the map, and every map key has a node.
        for (const k of listKeys) expect(v.map).toContain(k);
        for (const k of v.map) expect([...listKeys, v.loose?.key]).toContain(k);
        if (v.loose) {
          expect(listKeys).not.toContain(v.loose.key);
          expect(v.loose.at).toBeGreaterThanOrEqual(1);
          expect(v.loose.at).toBeLessThanOrEqual(capacity + 1);
        }
        if (v.probe !== undefined) expect(v.map).not.toContain(v.probe);
      }
    }
  });

  it('is back within capacity once each call returns', () => {
    const steps = run('1', 'put 2 1, get 2, put 3 2, get 2, get 3');
    expect(outputs(steps)).toEqual(['null', 'null', '1', 'null', '-1', '2']);
    for (const s of steps) {
      const v = viewOf(s);
      const done = v.tape[Math.min(v.current, v.tape.length - 1)].out !== undefined;
      if (done) expect(v.list.length).toBeLessThanOrEqual(1);
    }
  });

  it('names the evicted key in a caption', () => {
    const steps = run('2', 'put 1 1, put 2 2, get 1, put 3 3');
    expect(steps.some((s) => s.line === 38 && /\b2\b/.test(s.caption))).toBe(true);
  });
});

describe('LRU cache input', () => {
  it('reads plain, call-style and pasted LeetCode lines', () => {
    const want: Op[] = [
      { name: 'put', key: 1, value: 1 },
      { name: 'get', key: 1 },
    ];
    expect(parseOps('put 1 1, get 1')).toEqual(want);
    expect(parseOps('put(1, 1); get(1)')).toEqual(want);
    expect(parseOps('put 1 1\nget 1')).toEqual(want);
    expect(parseOps('lRUCache.put(1, 1); // cache is {1=1}\nlRUCache.get(1);    // return 1')).toEqual(want);
    expect(parseOps('PUT 1 1, Get 1')).toEqual(want);
  });

  it('rejects calls it cannot read, with the field named', () => {
    const bad = (ops: string) => () => lruCache.parse({ capacity: '2', ops });
    expect(bad('')).toThrow(/empty/);
    expect(bad('get 1 2')).toThrow(/get takes one key/);
    expect(bad('put 1')).toThrow(/put needs a key and a value/);
    expect(bad('put 1 1, remove 1')).toThrow(/remove 1/);
    expect(bad('put 1 1000')).toThrow(/999/);
    expect(bad(Array(21).fill('get 1').join(', '))).toThrow(/20/);
    try {
      bad('foo')();
    } catch (e) {
      expect((e as { field?: string }).field).toBe('ops');
    }
  });

  it('keeps capacity between 1 and 5', () => {
    expect(() => lruCache.parse({ capacity: '0', ops: 'get 1' })).toThrow(/1 to 5/);
    expect(() => lruCache.parse({ capacity: '6', ops: 'get 1' })).toThrow(/1 to 5/);
    expect(lruCache.parse({ capacity: '5', ops: 'get 1' }).capacity).toBe(5);
  });
});
