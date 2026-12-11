import type { Costs, LsmEntry, LsmFile } from '../core/types';
import { indexesFor } from './bloomMath';

/** One page holds 3 entry slots. */
const PAGE = 3;
export const MEMTABLE_SIZE = 4;
export const L0_TRIGGER = 2;
export const BLOOM_BITS = 8;
export const BLOOM_K = 2;

export type Check =
  | { where: 'mem'; result: 'hit' | 'tombstone' | 'absent' }
  | { where: string; result: 'range' | 'bloom-no' | 'false-positive' | 'hit' | 'tombstone'; page?: number };

export interface LEvent {
  kind: 'memtable' | 'flush' | 'compact' | 'get' | 'scan';
  key?: number;
  /** File ids created. */
  written: string[];
  read: { file: string; page: number }[];
  /** Compact only: file ids merged away. */
  inputs?: string[];
  /** Compact only: older copies of a key dropped because a newer one won. */
  staleDropped?: number;
  /** Compact only: tombstones dropped (each was the newest copy of its key). */
  tombstonesDropped?: number;
  /** Get only, in search order. */
  checks?: Check[];
  /** Get only. */
  found?: boolean;
  /** Scan only. */
  keys?: number[];
  /** Scan only: memtable (if it holds a key in range) + L0 files touched + (L1 touched ? 1 : 0). */
  sources?: number;
}

interface DiskFile {
  id: string;
  entries: LsmEntry[];
  bloom: boolean[];
  min: number;
  max: number;
}

const pagesOf = (n: number) => Math.ceil(n / PAGE);
const bloomIdx = (key: number) => indexesFor(String(key), BLOOM_BITS, BLOOM_K);

/**
 * A leveled LSM-tree that counts page I/O. The memtable, Bloom filters and file
 * key ranges live in memory (free); only reading a file page or writing a file
 * costs. L0 files may overlap; L1 files are disjoint and sorted.
 */
export class Lsm {
  private mem = new Map<number, boolean>(); // key -> tombstone
  private level0: DiskFile[] = []; // newest first
  private level1: DiskFile[] = []; // ascending
  private nextId = 1;
  private c = { writes: 0, gets: 0, scans: 0, pagesWritten: 0, pagesRead: 0, getReads: 0, scanReads: 0 };

  private makeFile(entries: LsmEntry[]): DiskFile {
    const bloom = new Array<boolean>(BLOOM_BITS).fill(false);
    for (const e of entries) for (const i of bloomIdx(e.key)) bloom[i] = true;
    const f: DiskFile = {
      id: `f${this.nextId++}`,
      entries,
      bloom,
      min: entries[0].key,
      max: entries[entries.length - 1].key,
    };
    this.c.pagesWritten += pagesOf(entries.length);
    return f;
  }

  private mutate(key: number, tombstone: boolean): LEvent[] {
    this.c.writes++;
    this.mem.set(key, tombstone);
    const events: LEvent[] = [{ kind: 'memtable', key, written: [], read: [] }];
    if (this.mem.size >= MEMTABLE_SIZE) {
      const entries = [...this.mem]
        .sort((a, b) => a[0] - b[0])
        .map(([k, t]) => ({ key: k, tombstone: t }));
      this.mem.clear();
      const f = this.makeFile(entries);
      this.level0.unshift(f);
      events.push({ kind: 'flush', written: [f.id], read: [] });
      if (this.level0.length >= L0_TRIGGER) events.push(this.compact());
    }
    return events;
  }

  private compact(): LEvent {
    const lo = Math.min(...this.level0.map((f) => f.min));
    const hi = Math.max(...this.level0.map((f) => f.max));
    const l1In = this.level1.filter((f) => f.max >= lo && f.min <= hi);
    const inputs = [...this.level0, ...l1In];
    const ev: LEvent = { kind: 'compact', written: [], read: [], inputs: inputs.map((f) => f.id) };
    for (const f of inputs)
      for (let p = 0; p < pagesOf(f.entries.length); p++) ev.read.push({ file: f.id, page: p });
    this.c.pagesRead += ev.read.length;
    // Oldest first so newer versions overwrite: L1, then L0 oldest -> newest.
    const merged = new Map<number, LsmEntry>();
    for (const f of [...l1In, ...[...this.level0].reverse()]) for (const e of f.entries) merged.set(e.key, e);
    const live = [...merged.values()].filter((e) => !e.tombstone).sort((a, b) => a.key - b.key);
    const entriesIn = inputs.reduce((n, f) => n + f.entries.length, 0);
    ev.tombstonesDropped = merged.size - live.length;
    ev.staleDropped = entriesIn - merged.size;
    const out: DiskFile[] = [];
    for (let i = 0; i < live.length; i += PAGE) {
      const f = this.makeFile(live.slice(i, i + PAGE).map((e) => ({ key: e.key, tombstone: false })));
      out.push(f);
      ev.written.push(f.id);
    }
    this.level0 = [];
    this.level1 = [...this.level1.filter((f) => !l1In.includes(f)), ...out].sort((a, b) => a.min - b.min);
    return ev;
  }

  put(key: number): LEvent[] {
    return this.mutate(key, false);
  }

  delete(key: number): LEvent[] {
    return this.mutate(key, true);
  }

  /** Index of the page a key lives on, or would sit on if absent (clamped to the last page). */
  private pageFor(f: DiskFile, key: number): { page: number; present: boolean; tombstone: boolean } {
    let pos = f.entries.findIndex((e) => e.key >= key);
    if (pos < 0) pos = f.entries.length;
    const e = f.entries[pos];
    const present = e !== undefined && e.key === key;
    return {
      page: Math.min(Math.floor(pos / PAGE), pagesOf(f.entries.length) - 1),
      present,
      tombstone: present && e.tombstone,
    };
  }

  get(key: number): LEvent[] {
    this.c.gets++;
    const ev: LEvent = { kind: 'get', key, written: [], read: [], checks: [], found: false };
    const checks = ev.checks!;
    if (this.mem.has(key)) {
      const t = this.mem.get(key)!;
      checks.push({ where: 'mem', result: t ? 'tombstone' : 'hit' });
      ev.found = !t;
      return [ev];
    }
    checks.push({ where: 'mem', result: 'absent' });
    const l1 = this.level1.find((f) => f.min <= key && key <= f.max);
    for (const f of [...this.level0, ...(l1 ? [l1] : [])]) {
      if (key < f.min || key > f.max) {
        checks.push({ where: f.id, result: 'range' });
        continue;
      }
      if (!bloomIdx(key).every((i) => f.bloom[i])) {
        checks.push({ where: f.id, result: 'bloom-no' });
        continue;
      }
      const { page, present, tombstone } = this.pageFor(f, key);
      ev.read.push({ file: f.id, page });
      this.c.getReads++;
      this.c.pagesRead++;
      if (!present) {
        checks.push({ where: f.id, result: 'false-positive', page });
        continue;
      }
      checks.push({ where: f.id, result: tombstone ? 'tombstone' : 'hit', page });
      ev.found = !tombstone;
      break;
    }
    return [ev];
  }

  scan(from: number, to: number): LEvent[] {
    this.c.scans++;
    const ev: LEvent = { kind: 'scan', written: [], read: [], keys: [] };
    const merged = new Map<number, boolean>(); // key -> tombstone, newest wins
    const add = (k: number, t: boolean) => {
      if (k >= from && k <= to && !merged.has(k)) merged.set(k, t);
    };
    let memTouched = false;
    for (const [k, t] of this.mem) {
      if (k >= from && k <= to) memTouched = true;
      add(k, t);
    }
    let l0Touched = 0;
    let l1Touched = false;
    const readFile = (f: DiskFile, isL1: boolean) => {
      let touched = false;
      for (let p = 0; p < pagesOf(f.entries.length); p++) {
        const page = f.entries.slice(p * PAGE, p * PAGE + PAGE);
        if (page[page.length - 1].key < from || page[0].key > to) continue;
        touched = true;
        ev.read.push({ file: f.id, page: p });
        this.c.scanReads++;
        this.c.pagesRead++;
        for (const e of page) add(e.key, e.tombstone);
      }
      if (touched) {
        if (isL1) l1Touched = true;
        else l0Touched++;
      }
    };
    for (const f of this.level0) readFile(f, false);
    for (const f of this.level1) readFile(f, true);
    ev.keys = [...merged].filter(([, t]) => !t).map(([k]) => k).sort((a, b) => a - b);
    ev.sources = (memTouched ? 1 : 0) + l0Touched + (l1Touched ? 1 : 0);
    return [ev];
  }

  memtable(): LsmEntry[] {
    return [...this.mem]
      .sort((a, b) => a[0] - b[0])
      .map(([key, tombstone]) => ({ key, tombstone }));
  }

  private view(files: DiskFile[], newerThan: (i: number) => Set<number>): LsmFile[] {
    return files.map((f, i) => {
      const newer = newerThan(i);
      return {
        id: f.id,
        entries: f.entries.map((e) => (newer.has(e.key) ? { ...e, stale: true } : { ...e })),
      };
    });
  }

  /** Keys with a version newer than L0 file index i (the memtable plus L0 files 0..i-1). */
  private keysAbove(i: number): Set<number> {
    const s = new Set(this.mem.keys());
    for (let j = 0; j < i; j++) for (const e of this.level0[j].entries) s.add(e.key);
    return s;
  }

  l0(): LsmFile[] {
    return this.view(this.level0, (i) => this.keysAbove(i));
  }

  l1(): LsmFile[] {
    return this.view(this.level1, () => this.keysAbove(this.level0.length));
  }

  costs(): Costs {
    const files = [...this.level0, ...this.level1];
    const newest = new Map<number, boolean>();
    for (const [k, t] of this.mem) newest.set(k, t);
    for (const f of files) for (const e of f.entries) if (!newest.has(e.key)) newest.set(e.key, e.tombstone);
    return {
      ...this.c,
      slotsOnDisk: files.reduce((s, f) => s + pagesOf(f.entries.length) * PAGE, 0),
      liveKeys: [...newest.values()].filter((t) => !t).length,
      liveOnDisk: [...new Set(files.flatMap((f) => f.entries.map((e) => e.key)))].filter((k) => newest.get(k) === false).length,
    };
  }
}
