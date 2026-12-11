import { describe, expect, it } from 'vitest';
import { makeRng } from '../core/random';
import { indexesFor } from './bloomMath';
import { BLOOM_BITS, BLOOM_K, MEMTABLE_SIZE, Lsm } from './lsmModel';
import type { LEvent } from './lsmModel';

const pages = (n: number) => Math.ceil(n / 3);

describe('lsm model', () => {
  it('get agrees with a reference map after random puts, deletes and gets', () => {
    const rng = makeRng(42);
    const l = new Lsm();
    const ref = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const k = rng.randrange(31);
      const op = rng.randrange(3);
      if (op === 0) {
        l.delete(k);
        ref.delete(k);
      } else if (op === 1) {
        l.put(k);
        ref.add(k);
      } else {
        expect(l.get(k)[0].found).toBe(ref.has(k));
      }
      const live = [...ref].sort((a, b) => a - b);
      expect(l.costs().liveKeys).toBe(live.length);
      if (i % 10 === 0) expect(l.scan(0, 99)[0].keys).toEqual(live);
    }
    for (let k = 0; k <= 30; k++) expect(l.get(k)[0].found).toBe(ref.has(k));
    expect(l.scan(0, 99)[0].keys).toEqual([...ref].sort((a, b) => a - b));
  });

  it('a put is a blind write: it reads nothing', () => {
    const l = new Lsm();
    const ev = Array.from({ length: 30 }, (_, i) => l.put(i % 7 === 0 ? i : 100 - i)).flat();
    for (const e of ev) if (e.kind !== 'compact') expect(e.read).toEqual([]);
    const c = l.costs();
    expect(c.getReads).toBe(0);
    expect(c.scanReads).toBe(0);
    // The only reads are compaction's: they are all in pagesRead.
    expect(c.pagesRead).toBe(ev.filter((e) => e.kind === 'compact').reduce((s, e) => s + e.read.length, 0));
    expect(c.writes).toBe(30);
  });

  it('the 4th put flushes one L0 file of 2 pages', () => {
    const l = new Lsm();
    const ev = [1, 2, 3, 4].flatMap((k) => l.put(k));
    expect(ev.map((e) => e.kind)).toEqual(['memtable', 'memtable', 'memtable', 'memtable', 'flush']);
    expect(l.memtable()).toEqual([]);
    expect(l.l0()).toHaveLength(1);
    expect(l.costs().pagesWritten).toBe(2);
    expect(ev[4].written).toEqual(['f1']);
  });

  it('the 2nd L0 file triggers a compaction into L1 files of up to 3 entries', () => {
    const l = new Lsm();
    const ev = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((k) => l.put(k));
    expect(ev.slice(-3).map((e) => e.kind)).toEqual(['memtable', 'flush', 'compact']);
    const compact = ev[ev.length - 1];
    expect(compact.inputs).toEqual(['f2', 'f1']);
    expect(compact.read).toHaveLength(4);
    expect(compact.written).toEqual(['f3', 'f4', 'f5']);
    expect(l.l0()).toEqual([]);
    expect(l.l1().map((f) => f.entries.map((e) => e.key))).toEqual([[1, 2, 3], [4, 5, 6], [7, 8]]);
    // 2 flushes x 2 pages + 3 compaction pages
    expect(l.costs().pagesWritten).toBe(7);
    expect(l.costs().pagesRead).toBe(4);
  });

  it('ascending keys: compaction never re-reads or rewrites old L1 files', () => {
    const l = new Lsm();
    const compacts: LEvent[] = [];
    for (let k = 0; k < 24; k++) compacts.push(...l.put(k).filter((e) => e.kind === 'compact'));
    expect(compacts).toHaveLength(3);
    const l0Ids = new Set<string>();
    const l2 = new Lsm();
    for (let k = 0; k < 24; k++)
      for (const e of l2.put(k)) {
        if (e.kind === 'flush') e.written.forEach((id) => l0Ids.add(id));
        if (e.kind === 'compact') for (const id of e.inputs!) expect(l0Ids.has(id)).toBe(true);
      }
  });

  it('overwriting a key in the memtable adds no disk entry', () => {
    const l = new Lsm();
    l.put(5);
    l.put(5);
    l.delete(5);
    l.put(5);
    expect(l.memtable()).toEqual([{ key: 5, tombstone: false }]);
    expect(l.l0()).toEqual([]);
    expect(l.costs().pagesWritten).toBe(0);
    expect(l.costs().slotsOnDisk).toBe(0);
    expect(l.costs().writes).toBe(4);
  });

  it('marks the older copy stale when a key is in L0 and L1', () => {
    const l = new Lsm();
    [1, 2, 3, 4, 5, 6, 7, 8].forEach((k) => l.put(k)); // all in L1
    [2, 20, 21, 22].forEach((k) => l.put(k)); // L0 has 2
    const l1 = l.l1().flatMap((f) => f.entries);
    expect(l1.find((e) => e.key === 2)!.stale).toBe(true);
    expect(l1.find((e) => e.key === 3)!.stale).toBeUndefined();
    expect(l.l0()[0].entries.find((e) => e.key === 2)!.stale).toBeUndefined();
    l.put(2);
    expect(l.memtable()[0].stale).toBeUndefined();
    expect(l.l0()[0].entries.find((e) => e.key === 2)!.stale).toBe(true);
  });

  it('a tombstone stops a get with found = false, and compaction drops it', () => {
    const l = new Lsm();
    [1, 2, 3, 4, 5, 6, 7, 8].forEach((k) => l.put(k));
    l.delete(3);
    const mem = l.get(3)[0];
    expect(mem.found).toBe(false);
    expect(mem.checks).toEqual([{ where: 'mem', result: 'tombstone' }]);
    [10, 11, 12].forEach((k) => l.put(k)); // flush: tombstone in L0
    const g = l.get(3)[0];
    expect(g.found).toBe(false);
    expect(g.checks!.at(-1)).toMatchObject({ where: l.l0()[0].id, result: 'tombstone' });
    expect(l.l0()[0].entries.some((e) => e.key === 3 && e.tombstone)).toBe(true);
    [13, 14, 15, 16].forEach((k) => l.put(k)); // second flush -> compact
    expect(l.l0()).toEqual([]);
    expect(l.l1().flatMap((f) => f.entries).some((e) => e.tombstone || e.key === 3)).toBe(false);
    expect(l.get(3)[0].found).toBe(false);
  });

  it('get skips files by range and Bloom filter for free, and a false positive costs 1 read', () => {
    const l = new Lsm();
    [10, 20, 30, 40].forEach((k) => l.put(k)); // one L0 file f1, range 10..40
    const bits = new Array<boolean>(BLOOM_BITS).fill(false);
    for (const k of [10, 20, 30, 40]) for (const i of indexesFor(String(k), BLOOM_BITS, BLOOM_K)) bits[i] = true;
    const maybe = (k: number) => indexesFor(String(k), BLOOM_BITS, BLOOM_K).every((i) => bits[i]);
    const present = new Set([10, 20, 30, 40]);
    let fp = -1;
    let no = -1;
    for (let k = 11; k < 40; k++) {
      if (present.has(k)) continue;
      if (fp < 0 && maybe(k)) fp = k;
      if (no < 0 && !maybe(k)) no = k;
    }
    expect(fp).toBeGreaterThan(0);
    expect(no).toBeGreaterThan(0);

    const before = l.costs();
    const out = l.get(5)[0];
    expect(out.checks).toEqual([{ where: 'mem', result: 'absent' }, { where: 'f1', result: 'range' }]);
    expect(out.read).toEqual([]);
    expect(l.get(no)[0].checks!.at(-1)).toEqual({ where: 'f1', result: 'bloom-no' });
    expect(l.costs().getReads).toBe(before.getReads);

    const f = l.get(fp)[0];
    expect(f.found).toBe(false);
    expect(f.checks!.at(-1)).toMatchObject({ where: 'f1', result: 'false-positive' });
    expect(f.read).toHaveLength(1);
    expect(l.costs().getReads).toBe(before.getReads + 1);

    const h = l.get(30)[0];
    expect(h.checks!.at(-1)).toEqual({ where: 'f1', result: 'hit', page: 0 });
    expect(h.found).toBe(true);
    expect(l.costs().getReads).toBe(before.getReads + 2);
    expect(l.costs().pagesRead).toBe(before.pagesRead + 2);
  });

  it('a scan reads only pages overlapping the range and counts sources', () => {
    const l = new Lsm();
    for (let k = 1; k <= 9; k++) l.put(k); // 8 -> L1 [1-3][4-6][7-8]; 9 in memtable
    [20, 21, 22].forEach((k) => l.put(k)); // flush f6 into L0: 9,20,21,22
    const before = l.costs();
    const ev = l.scan(5, 9)[0];
    // L1 pages [4-6] and [7-8] overlap; L0 f6 holds 9..22 in pages [9,20,21] [22]: page 0 overlaps
    expect(ev.keys).toEqual([5, 6, 7, 8, 9]);
    expect(ev.read).toHaveLength(3);
    // the memtable is empty, so only f6 and L1 are sources
    expect(ev.sources).toBe(2);
    expect(l.costs().scanReads - before.scanReads).toBe(3);
    expect(l.costs().pagesRead - before.pagesRead).toBe(3);
    const none = l.scan(100, 200)[0];
    expect(none.read).toEqual([]);
    expect(none.sources).toBe(0);
    expect(none.keys).toEqual([]);
    l.put(30);
    expect(l.scan(5, 9)[0].sources).toBe(2); // 30 is outside 5-9: the memtable doesn't count
    expect(l.scan(5, 30)[0].sources).toBe(3);
  });

  it('compaction merges only the overlapping L1 files and leaves the others alone', () => {
    const l = new Lsm();
    for (let k = 1; k <= 8; k++) l.put(k); // L1: f3 [1,2,3], f4 [4,5,6], f5 [7,8]
    expect(l.l1().map((f) => f.id)).toEqual(['f3', 'f4', 'f5']);
    [5, 6, 10, 11].forEach((k) => l.put(k)); // flush f6
    const before = l.costs();
    const ev = [l.put(12), l.put(13), l.delete(7), l.put(14)].flat(); // flush f7 -> compact keys 5..14
    const compact = ev.find((e) => e.kind === 'compact')!;
    expect(compact.inputs).toEqual(['f7', 'f6', 'f4', 'f5']);
    // f7 2 pages + f6 2 pages + f4 1 page + f5 1 page; f3 [1-3] is outside 5..14 and is not read
    expect(compact.read).toHaveLength(6);
    expect(compact.read.some((r) => r.file === 'f3')).toBe(false);
    expect(compact.staleDropped).toBe(3); // old 5, 6 and 7
    expect(compact.tombstonesDropped).toBe(1); // 7
    const l1 = l.l1();
    expect(l1[0]).toEqual({ id: 'f3', entries: [1, 2, 3].map((key) => ({ key, tombstone: false })) });
    expect(l1.map((f) => f.entries.map((e) => e.key))).toEqual([[1, 2, 3], [4, 5, 6], [8, 10, 11], [12, 13, 14]]);
    expect(l.costs().pagesWritten - before.pagesWritten).toBe(2 + 3);
    expect(l.costs().pagesRead - before.pagesRead).toBe(6);
  });

  it('slotsOnDisk is pages x 3 over all files, memtable excluded', () => {
    const l = new Lsm();
    [1, 2, 3].forEach((k) => l.put(k));
    expect(l.costs().slotsOnDisk).toBe(0);
    l.put(4);
    expect(l.costs().slotsOnDisk).toBe(6);
    [5, 6, 7, 8].forEach((k) => l.put(k)); // L1 3,3,2 entries -> 9 slots
    expect(l.costs().slotsOnDisk).toBe(9);
  });

  it('counters match the events', () => {
    const rng = makeRng(7);
    const l = new Lsm();
    for (let i = 0; i < 200; i++) {
      const k = rng.randrange(40);
      const op = rng.randrange(4);
      const b = l.costs();
      if (op === 3) {
        const [e] = l.get(k);
        expect(l.costs().getReads - b.getReads).toBe(e.read.length);
        expect(l.costs().pagesRead - b.pagesRead).toBe(e.read.length);
        expect(e.checks!.filter((c) => 'page' in c)).toHaveLength(e.read.length);
      } else if (op === 2) {
        const [e] = l.scan(k, k + 10);
        expect(l.costs().scanReads - b.scanReads).toBe(e.read.length);
        expect(l.costs().pagesRead - b.pagesRead).toBe(e.read.length);
      } else {
        const ev = op === 1 ? l.put(k) : l.delete(k);
        const a = l.costs();
        // a flush writes the whole memtable; a compaction's output files are all in L1 afterwards
        const written = ev.reduce(
          (n, e) =>
            n +
            (e.kind === 'flush'
              ? pages(MEMTABLE_SIZE)
              : e.written.reduce((t, id) => t + pages(l.l1().find((f) => f.id === id)!.entries.length), 0)),
          0,
        );
        expect(a.pagesWritten - b.pagesWritten).toBe(written);
        expect(a.pagesRead - b.pagesRead).toBe(ev.reduce((s, e) => s + e.read.length, 0));
        expect(a.writes - b.writes).toBe(1);
      }
    }
  });
});

describe('lsm liveOnDisk', () => {
  it('excludes memtable-only keys, counts overwritten keys with an older disk copy, excludes deleted keys', () => {
    const l = new Lsm();
    expect(l.costs().liveOnDisk).toBe(0);
    [1, 2, 3, 4].forEach((k) => l.put(k)); // flushed: 1-4 on disk
    expect(l.costs().liveOnDisk).toBe(4);
    l.put(9); // memtable only
    expect(l.costs().liveKeys).toBe(5);
    expect(l.costs().liveOnDisk).toBe(4);
    l.put(2); // overwritten in memtable, older copy on disk
    expect(l.costs().liveOnDisk).toBe(4);
    l.delete(3); // newest version is a tombstone
    expect(l.costs().liveOnDisk).toBe(3);
    expect(l.costs().liveKeys).toBe(4);
  });
});
