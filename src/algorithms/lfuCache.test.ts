import { describe, expect, it } from 'vitest';
import { lfuCache } from './lfuCache';
import type { Op } from './cacheCalls';
import { makeRng } from '../core/random';
import type { LfuView, Step } from '../core/types';

const run = (capacity: string, ops: string) => lfuCache.run(lfuCache.parse({ capacity, ops }));
const viewOf = (s: Step) => s.view as LfuView;
const last = (steps: Step[]) => viewOf(steps[steps.length - 1]);
const outputs = (steps: Step[]) => last(steps).tape.map((t) => t.out);

/** The definition, done slowly: count uses, stamp the time of each use, and scan to evict. */
function reference(capacity: number, ops: Op[]) {
  const cache = new Map<number, { value: number; freq: number; used: number }>();
  const out: string[] = ['null'];
  ops.forEach((op, time) => {
    const hit = cache.get(op.key);
    if (op.name === 'get') {
      if (!hit) return void out.push('-1');
      hit.freq++;
      hit.used = time;
      return void out.push(String(hit.value));
    }
    out.push('null');
    if (hit) {
      Object.assign(hit, { value: op.value, freq: hit.freq + 1, used: time });
      return;
    }
    if (cache.size === capacity) {
      const [victim] = [...cache].sort(([, a], [, b]) => a.freq - b.freq || a.used - b.used)[0];
      cache.delete(victim);
    }
    cache.set(op.key, { value: op.value, freq: 1, used: time });
  });
  // Buckets lowest count first, each oldest use first.
  const freqs = [...new Set([...cache.values()].map((e) => e.freq))].sort((a, b) => a - b);
  const buckets = freqs.map((freq) => ({
    freq,
    keys: [...cache]
      .filter(([, e]) => e.freq === freq)
      .sort(([, a], [, b]) => a.used - b.used)
      .map(([k]) => k),
  }));
  return { out, buckets };
}

const randomOps = (rng: ReturnType<typeof makeRng>, n: number, keys: number): Op[] =>
  Array.from({ length: n }, () =>
    rng.randrange(2)
      ? { name: 'get', key: rng.randrange(keys) }
      : { name: 'put', key: rng.randrange(keys), value: rng.randrange(100) },
  );

describe('LFU cache', () => {
  it('matches LeetCode example 1', () => {
    const steps = run('2', 'put 1 1, put 2 2, get 1, put 3 3, get 2, get 3, put 4 4, get 1, get 3, get 4');
    expect(outputs(steps)).toEqual(['null', 'null', 'null', '1', 'null', '-1', '3', 'null', '-1', '3', '4']);
  });

  it('breaks a tie by evicting the least recently used key', () => {
    const steps = run('2', 'put 1 1, put 2 2, put 3 3, get 1, get 2, get 3');
    expect(outputs(steps)).toEqual(['null', 'null', 'null', 'null', '-1', '2', '3']);
  });

  it('keeps a popular key that LRU would have evicted', () => {
    const steps = run('2', 'put 1 1, get 1, get 1, put 2 2, put 3 3, put 4 4, get 1');
    expect(outputs(steps).at(-1)).toBe('1');
  });

  it('counts an update as a use', () => {
    const steps = run('2', 'put 1 1, put 2 2, put 1 10, put 3 3, get 2, get 1');
    expect(outputs(steps)).toEqual(['null', 'null', 'null', 'null', 'null', '-1', '10']);
  });

  it('agrees with a reference cache on random calls', () => {
    const rng = makeRng(460);
    for (let trial = 0; trial < 300; trial++) {
      const capacity = 1 + rng.randrange(4);
      const ops = randomOps(rng, 1 + rng.randrange(20), 6);
      const steps = lfuCache.run({ capacity, ops });
      const want = reference(capacity, ops);
      expect(outputs(steps)).toEqual(want.out);
      expect(last(steps).buckets).toEqual(want.buckets);
    }
  });

  it('keeps the map, the buckets and min_freq in step', () => {
    const rng = makeRng(11);
    for (let trial = 0; trial < 100; trial++) {
      const capacity = 1 + rng.randrange(4);
      for (const s of lfuCache.run({ capacity, ops: randomOps(rng, 20, 7) })) {
        const v = viewOf(s);
        const inBuckets = v.buckets.flatMap((b) => b.keys);
        expect(new Set(inBuckets).size).toBe(inBuckets.length);
        expect(v.buckets.length).toBeLessThanOrEqual(capacity);
        // A bucket can be empty only between taking its last key (line 12 or 32) and deleting it.
        if (s.line !== 12 && s.line !== 32) expect(v.buckets.every((b) => b.keys.length > 0)).toBe(true);
        expect(v.buckets.map((b) => b.freq)).toEqual([...v.buckets.map((b) => b.freq)].sort((a, b) => a - b));
        expect(v.nodes.length).toBeLessThanOrEqual(capacity);
        // A key in a bucket is in the map with that count.
        for (const b of v.buckets)
          for (const k of b.keys) expect(v.nodes.find((n) => n.key === k)?.freq).toBe(b.freq);
        // Every key in the map is in a bucket or in hand.
        for (const n of v.nodes) expect([...inBuckets, v.loose?.key]).toContain(n.key);
        if (v.loose) expect(inBuckets).not.toContain(v.loose.key);
        if (v.probe !== undefined) expect(v.nodes.map((n) => n.key)).not.toContain(v.probe);
        // Once a call has returned, min_freq names the lowest bucket.
        const done = v.tape[Math.min(v.current, v.tape.length - 1)].out !== undefined;
        if (done && v.buckets.length) expect(v.minFreq).toBe(v.buckets[0].freq);
      }
    }
  });

  it('says why the evicted key was chosen', () => {
    const steps = run('2', 'put 1 1, put 2 2, put 3 3');
    expect(steps.some((s) => s.line === 31 && /tie/.test(s.caption) && /\b1\b/.test(s.caption))).toBe(true);
  });

  it('keeps capacity between 1 and 4', () => {
    expect(() => lfuCache.parse({ capacity: '0', ops: 'get 1' })).toThrow(/1 to 4/);
    expect(() => lfuCache.parse({ capacity: '5', ops: 'get 1' })).toThrow(/1 to 4/);
    expect(() => lfuCache.parse({ capacity: '2', ops: 'LFUCache lfu = new LFUCache(2)' })).toThrow(/capacity/);
  });
});
