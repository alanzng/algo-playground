import { describe, expect, it } from 'vitest';
import { BTREE_LINE, btreeVsLsm, MAX_OPS } from './btreeVsLsm';
import type { Op } from './btreeVsLsm';
import { BTree } from './btreeModel';
import { Lsm } from './lsmModel';
import { codeFor } from '../core/code';
import { makeRng } from '../core/random';
import type { InputError } from '../core/parse';
import type { Algorithm, Costs, Step, StorageView } from '../core/types';

const last = (steps: Step[]) => steps[steps.length - 1];
const run = (ops: string) => btreeVsLsm.run(btreeVsLsm.parse({ ops }));
const final = (ops: string) => last(run(ops)).view as StorageView;
const preset = (label: string) => btreeVsLsm.presets!.find((p) => p.label === label)!.values.ops;
const ratio = (c: Costs, k: 'wa' | 'get' | 'scan' | 'space') =>
  k === 'wa'
    ? (c.pagesWritten * 3) / c.writes
    : k === 'get'
      ? c.getReads / c.gets
      : k === 'scan'
        ? c.scanReads / c.scans
        : c.slotsOnDisk / c.liveOnDisk;
const view = (s: Step) => s.view as StorageView;
const PRESETS = ['Write-heavy', 'Read-heavy', 'Updates', 'Range scans'];

/** A random workload of puts, gets, deletes and scans over a small key space, so keys repeat. */
const randomOps = (seed: number): string => {
  const rng = makeRng(seed);
  return Array.from({ length: 5 + rng.randrange(36) }, () => {
    const k = rng.randrange(40);
    switch (rng.randrange(6)) {
      case 0:
        return `delete ${k}`;
      case 1:
        return `get ${k}`;
      case 2:
        return `scan ${k}-${Math.min(99, k + rng.randrange(25))}`;
      default:
        return `put ${k}`;
    }
  }).join(', ');
};

/** Page counts a caption states, e.g. "Cost: 1 page read, 2 pages written", "none written", "no disk write". */
const stated = (caption: string) => {
  const num = (re: RegExp) => {
    const m = re.exec(caption);
    return m ? Number(m[1]) : undefined;
  };
  return {
    read: num(/(\d+) pages? read/),
    written: num(/(\d+) pages? written/) ?? num(/writes (\d+) pages?/) ?? (/none written|no disk write/.test(caption) ? 0 : undefined),
  };
};

describe('btree vs lsm: parsing', () => {
  it('accepts commas, newlines, mixed case and an en dash', () => {
    expect(btreeVsLsm.parse({ ops: 'PUT 3,\nget 3, scan 1–5' })).toEqual([
      { kind: 'put', key: 3 },
      { kind: 'get', key: 3 },
      { kind: 'scan', from: 1, to: 5 },
    ]);
  });
  it.each([
    ['pt 7', /isn't an operation/],
    ['put 100', /0.*99/],
    ['scan 8-2', /8.*2/],
    ['', /empty/i],
    [Array(41).fill('put 1').join(','), /40/],
  ])('rejects %s on the ops field', (ops, msg) => {
    expect(() => btreeVsLsm.parse({ ops })).toThrow(msg);
    try {
      btreeVsLsm.parse({ ops });
    } catch (e) {
      expect((e as InputError).field).toBe('ops');
    }
  });
});

describe('btree vs lsm: steps', () => {
  it('starts and ends with focus both, and runs B-tree steps before LSM steps for each op', () => {
    const steps = run('put 1, put 2, get 1, scan 0-5, delete 2');
    expect(view(steps[0]).focus).toBe('both');
    expect(view(last(steps)).focus).toBe('both');
    const mid = steps.slice(1, -1).map((s) => (view(s).focus === 'btree' ? 'b' : view(s).focus === 'lsm' ? 'l' : '?'));
    expect(mid.join('')).toMatch(/^(b+l+)+$/);
    expect(steps.slice(1, -1).every((s) => (view(s).focus === 'lsm') === (s.tab === 1))).toBe(true);
  });
  it('every step line is valid for its tab', () => {
    for (const label of ['Write-heavy', 'Read-heavy', 'Updates', 'Range scans'])
      for (const s of run(preset(label))) {
        expect(s.line).toBeGreaterThanOrEqual(1);
        expect(s.line).toBeLessThanOrEqual(codeFor(btreeVsLsm as Algorithm, s).length);
        expect(s.caption.length).toBeGreaterThan(0);
      }
    expect(btreeVsLsm.codeTabs!.map((t) => t.label)).toHaveLength(2);
  });
  it('reserve is the max over the run, the same on every step', () => {
    const steps = run(preset('Write-heavy'));
    const r = view(steps[0]).reserve;
    for (const s of steps) expect(view(s).reserve).toEqual(r);
    expect(r.btreeLevels).toBe(Math.max(...steps.map((s) => view(s).btree.length)));
    expect(r.l0Files).toBe(Math.max(...steps.map((s) => view(s).l0.length)));
    expect(r.l1Files).toBe(Math.max(...steps.map((s) => view(s).l1.length)));
    expect(r.btreeLevels).toBeGreaterThan(1);
    expect(r.btreeWidths).toHaveLength(r.btreeLevels);
    r.btreeWidths.forEach((w, d) =>
      expect(w).toBe(Math.max(...steps.map((s) => view(s).btree[view(s).btree.length - 1 - d]?.length ?? 0))),
    );
    expect(r.btreeWidths[0]).toBe(12);
  });
  it('omits summary rows with no gets, no scans or no live keys', () => {
    expect(final('put 1, put 2, put 3, put 4, delete 1').summary!.map((r) => r.metric)).toEqual(['Write amplification', 'Space amplification']);
    expect(final('put 1, put 2, put 3, put 4, get 1, scan 0-5').summary!.map((r) => r.metric)).toEqual([
      'Write amplification',
      'Pages read per get',
      'Pages per scan',
      'Space amplification',
    ]);
  });
  it('has no space row while every live key is still in the memtable', () => {
    expect(final('put 1, put 2, get 1').summary!.map((r) => r.metric)).toEqual(['Pages read per get']);
    expect(run('put 1, put 2, get 1').every((s) => s.vars.side !== 'LSM-tree' || s.vars.space === '—')).toBe(true);
  });
  it('the space variable is the acting side\'s own, as its counter on the stage shows it', () => {
    const steps = run('put 1, put 2, get 1');
    const b = steps.filter((s) => s.vars.side === 'B-tree');
    expect(b.map((s) => s.vars.space)).toEqual(['3.0×', '1.5×', '1.5×']);
    for (const ops of PRESETS.map(preset))
      for (const s of run(ops)) {
        if (s.vars.side === undefined || s.vars.side === 'both') continue;
        const c = view(s).counters[s.vars.side === 'B-tree' ? 'btree' : 'lsm'];
        expect(s.vars.space).toBe(c.liveOnDisk > 0 ? `${ratio(c, 'space').toFixed(1)}×` : '—');
      }
  });
  it('B-tree steps show the tree and counters from before a split until the split step', () => {
    const steps = run('put 1, put 2, put 3, put 4');
    const overflow = steps.find((s) => s.caption.startsWith('Put 4: leaf page b0 is full'))!;
    const v = view(overflow);
    expect(v.btree).toEqual([[{ id: 0, keys: [1, 2, 3, 4] }]]);
    expect(v.counters.btree.pagesWritten).toBe(3);
    expect(v.counters.btree.slotsOnDisk).toBe(3);
    expect(overflow.line).toBe(BTREE_LINE.overflow);
    const split = steps.find((s) => s.caption.startsWith('Split'))!;
    expect(view(split).btree.length).toBe(2);
    expect(view(split).counters.btree.pagesWritten).toBe(6);
    expect(split.caption).toMatch(/copied up/);
  });
  it('an empty scan is fine, and the memtable only counts as a source when it has keys in range', () => {
    const lsmScan = (ops: string) => run(ops).find((s) => s.vars.side === 'LSM-tree' && s.vars.op?.toString().startsWith('scan'))!;
    expect(lsmScan('put 1, scan 50-60').caption).toMatch(/nothing to read/);
    expect(lsmScan('put 1, scan 0-5').caption).toMatch(/merged 1 source\./);
  });
  it('limits the run to MAX_OPS operations', () => {
    expect(MAX_OPS).toBe(40);
    expect(() => run(Array(40).fill('put 1').join(','))).not.toThrow();
  });
  it('the final caption names a winner and a reason for each shown row', () => {
    for (const ops of [...PRESETS.map(preset), ...Array.from({ length: 20 }, (_, i) => randomOps(100 + i))]) {
      const steps = run(ops);
      const v = view(last(steps));
      for (const r of v.summary!) {
        const said = r.winner === 'tie' ? `${r.metric}: a tie; ` : `${r.metric}: ${r.winner === 'btree' ? 'B-tree' : 'LSM-tree'} wins, because `;
        expect(last(steps).caption, ops).toContain(said);
      }
    }
  });
  it('the final caption gives each preset\'s reasons', () => {
    const caption = (label: string) => last(run(preset(label))).caption;
    expect(caption('Write-heavy')).toMatch(
      /Write amplification: LSM-tree wins, because the B-tree rewrote a page on every write \(\+\d+ pages from \d+ splits\), while the LSM wrote in batches: \d+ flushes \(\d+ pages\) and \d+ compactions/,
    );
    expect(caption('Write-heavy')).toMatch(/the B-tree's part-full pages leave \d+ slots empty/);
    expect(caption('Read-heavy')).toMatch(/Pages read per get: B-tree wins, because each B-tree get read 1 leaf page, while the LSM read \d+ pages for 12 gets; \d+ of those reads were Bloom false positives/);
    expect(caption('Updates')).toMatch(/Space amplification: B-tree wins, because .*the LSM's files hold \d+ stale copies/);
    expect(caption('Range scans')).toMatch(
      /Pages per scan: B-tree wins, because the B-tree's scans read \d+ pages along its linked leaves, while the LSM's scans merged \d+ sources and read \d+ pages \(Bloom filters can't help with ranges\)/,
    );
  });
  it('says so honestly when part-empty B-tree leaves make scans favour the LSM', () => {
    const ops = `${Array.from({ length: 12 }, (_, i) => `put ${i + 1}`).join(', ')}, scan 1-12`;
    const v = final(ops);
    expect(v.summary!.find((r) => r.metric === 'Pages per scan')!.winner).toBe('lsm');
    expect(last(run(ops)).caption).toMatch(/Pages per scan: LSM-tree wins, because the B-tree's leaves are part-empty after 2 \+ 2 splits/);
  });
  it('does not let unflushed LSM writes look like a win', () => {
    const steps = run('put 7, put 3, get 3, delete 7, scan 2-8');
    const v = view(last(steps));
    expect(v.counters.lsm.pagesWritten).toBe(0);
    expect(v.summary!.map((r) => r.metric)).not.toContain('Write amplification');
    expect(last(steps).caption).toContain("Write amplification isn't compared: the LSM hasn't written to disk yet, so its 3 writes in the memtable haven't been paid for.");
    expect(last(steps).caption).toMatch(/Pages per scan: LSM-tree wins, because the LSM took keys from its memtable for free/);
    expect(last(run('delete 5')).caption).toMatch(/^Nothing to compare yet\. .*its 1 write in the memtable hasn't been paid for\.$/);
    expect(last(run('put 1, put 2, put 3, put 4, put 5, put 6')).caption).toMatch(/2 writes are still in the memtable and haven't been paid for yet\.$/);
    expect(last(run('put 1, put 2, put 3, put 4')).caption).not.toMatch(/memtable/);
  });
});

describe('btree vs lsm: captions agree with the counters', () => {
  const workloads = [...PRESETS.map((p) => [p, preset(p)]), ...Array.from({ length: 40 }, (_, i) => [`random #${i}`, randomOps(i + 1)])];
  it.each(workloads)('%s: every page count a caption states is that step\'s counter change', (_, ops) => {
    const steps = run(ops);
    steps.forEach((s, i) => {
      const v = view(s);
      if (v.focus === 'both') return;
      const now = v.counters[v.focus];
      const before = view(steps[i - 1]).counters[v.focus];
      const delta = { read: now.pagesRead - before.pagesRead, written: now.pagesWritten - before.pagesWritten };
      const said = stated(s.caption);
      const where = `${s.caption} (step ${i})`;
      if (said.read !== undefined || delta.read > 0) expect(said.read, where).toBe(delta.read);
      if (said.written !== undefined || delta.written > 0) expect(said.written, where).toBe(delta.written);
    });
  });
  it('B-tree writes say they read the leaf as well', () => {
    const captions = run('put 1, put 1, delete 1, put 2, put 3, put 4, put 5').filter((s) => s.vars.side === 'B-tree').map((s) => s.caption);
    expect(captions.filter((c) => /^(Put|Delete) \d+:/.test(c)).every((c) => /1 page read/.test(c))).toBe(true);
  });
  it('split notes name the halves, the parent that gains a key, and a new root', () => {
    const steps = run('put 1, put 2, put 3, put 4, put 5, put 6');
    const notes = steps.filter((s) => s.caption.startsWith('Split')).map((s) => Object.values(view(s).notes).sort());
    expect(notes).toEqual([
      ['new root', 'split', 'split'],
      ['+5', 'split', 'split'],
    ]);
  });
});

describe('btree vs lsm: scans return what a reference map holds', () => {
  const seeds = Array.from({ length: 30 }, (_, i) => 500 + i);
  /** The keys each scan should return, replaying the ops on a plain set. */
  const expected = (ops: Op[]) => {
    const ref = new Set<number>();
    const out: number[][] = [];
    for (const op of ops) {
      if (op.kind === 'put') ref.add(op.key);
      else if (op.kind === 'delete') ref.delete(op.key);
      else if (op.kind === 'scan') out.push([...ref].filter((k) => k >= op.from && k <= op.to).sort((a, b) => a - b));
    }
    return out;
  };
  it('the random workloads scan plenty of non-empty ranges', () => {
    const scans = seeds.flatMap((seed) => expected(btreeVsLsm.parse({ ops: randomOps(seed) })));
    expect(scans.filter((keys) => keys.length > 1).length).toBeGreaterThan(20);
  });
  it.each(seeds)('both models agree with the reference (seed %i)', (seed) => {
    const ops = btreeVsLsm.parse({ ops: randomOps(seed) });
    const bt = new BTree();
    const ls = new Lsm();
    const got = { b: [] as number[][], l: [] as number[][] };
    for (const op of ops) {
      if (op.kind === 'scan') {
        got.b.push(bt.scan(op.from, op.to)[0].keys!);
        got.l.push(ls.scan(op.from, op.to)[0].keys!);
      } else {
        bt[op.kind](op.key);
        ls[op.kind](op.key);
      }
    }
    expect(got.b).toEqual(expected(ops));
    expect(got.l).toEqual(expected(ops));
  });
  it.each(seeds)('each side\'s scan step reports the reference count (seed %i)', (seed) => {
    const text = randomOps(seed);
    const counts = expected(btreeVsLsm.parse({ ops: text })).map((keys) => keys.length);
    const steps = run(text).filter((s) => String(s.vars.op).startsWith('scan'));
    const returned = (side: string) =>
      steps.filter((s) => s.vars.side === side).map((s) => Number(/(\d+) keys? returned/.exec(s.caption)![1]));
    expect(returned('B-tree')).toEqual(counts);
    expect(returned('LSM-tree')).toEqual(counts);
  });
});

describe('btree vs lsm: stale copies and tombstones', () => {
  const lsmCaptions = (ops: string) => run(ops).filter((s) => s.vars.side === 'LSM-tree').map((s) => s.caption);
  it('a delete only claims an old copy on disk when there is one', () => {
    for (const ops of ['put 1, delete 1', 'delete 5'])
      for (const c of lsmCaptions(ops)) expect(c).not.toMatch(/copy of|stale|until compaction/);
    expect(lsmCaptions('delete 5')[0]).toMatch(/blind write/);
    const del = lsmCaptions('put 1, put 2, put 3, put 4, delete 2').at(-1)!;
    expect(del).toMatch(/The copy of 2 in f1 is now stale/);
  });
  it('a put that shadows a key in an L0 file draws that copy stale, before and at the flush', () => {
    const steps = run('put 10, put 20, put 30, put 40, put 50, put 60, put 70, put 30');
    const lsm = steps.filter((s) => s.vars.side === 'LSM-tree' && s.vars.op === 'put 30');
    const mem = lsm.filter((s) => s.caption.startsWith('Put 30')).at(-1)!;
    const flush = lsm.find((s) => s.caption.startsWith('The memtable is full'))!;
    expect(mem.caption).toMatch(/The copy of 30 in f1 is now stale/);
    for (const s of [mem, flush]) {
      const f1 = view(s).l0.find((f) => f.id === 'f1')!;
      expect(f1.entries.find((e) => e.key === 30)!.stale).toBe(true);
      expect(f1.entries.find((e) => e.key === 20)!.stale).toBeUndefined();
    }
    expect(flush.caption).toMatch(/Older copies of 30 stay on disk as stale entries/);
  });
  it('compaction says what it dropped', () => {
    const c = lsmCaptions('put 1, put 2, put 3, put 4, delete 1, delete 2, delete 3, delete 4').at(-1)!;
    expect(c).toMatch(/every key was deleted, so nothing is written and it dropped 4 stale copies and 4 tombstones/);
    expect(lsmCaptions(preset('Updates')).some((x) => /Compaction.*dropped \d+ stale copies/.test(x))).toBe(true);
  });
  it('Updates captions point out stale copies', () => {
    expect(lsmCaptions(preset('Updates')).filter((c) => c.includes('stale')).length).toBeGreaterThan(3);
  });
});

describe('btree vs lsm: presets tell their stories', () => {
  it('has the four presets in order, the first equal to the default', () => {
    expect(btreeVsLsm.presets!.map((p) => p.label)).toEqual(['Write-heavy', 'Read-heavy', 'Updates', 'Range scans']);
    expect(btreeVsLsm.presets![0].values.ops).toBe(btreeVsLsm.fields[0].defaultValue);
    for (const p of btreeVsLsm.presets!) expect(() => btreeVsLsm.parse(p.values)).not.toThrow();
  });
  it('LSM space amplification is never below 1 at any step of any preset', () => {
    for (const p of btreeVsLsm.presets!)
      for (const s of run(p.values.ops)) {
        const c = view(s).counters.lsm;
        if (c.liveOnDisk > 0) expect(ratio(c, 'space')).toBeGreaterThanOrEqual(1);
      }
  });
  it('Write-heavy: mostly ascending puts and 2 gets; LSM write amplification is lower', () => {
    const ops = btreeVsLsm.parse({ ops: preset('Write-heavy') });
    const keys = ops.flatMap((o) => (o.kind === 'put' ? [o.key] : []));
    expect(ops.filter((o) => o.kind === 'get')).toHaveLength(2);
    expect(keys.length).toBeGreaterThanOrEqual(20);
    const rising = keys.slice(1).filter((k, i) => k > keys[i]).length;
    expect(rising / (keys.length - 1)).toBeGreaterThan(0.8);
    const v = final(preset('Write-heavy'));
    expect(ratio(v.counters.lsm, 'wa')).toBeLessThan(ratio(v.counters.btree, 'wa'));
  });
  it('Read-heavy: B-tree reads per get ≤ LSM, with at least one Bloom false positive', () => {
    const steps = run(preset('Read-heavy'));
    const v = last(steps).view as StorageView;
    expect(ratio(v.counters.btree, 'get')).toBeLessThanOrEqual(ratio(v.counters.lsm, 'get'));
    expect(steps.some((s) => Object.values((s.view as StorageView).notes).some((n) => n?.includes('wasted')))).toBe(true);
  });
  it('Updates: at some step the LSM uses more space per live key than the B-tree', () => {
    const steps = run(preset('Updates'));
    expect(
      steps.some((s) => {
        const c = view(s).counters;
        return c.lsm.liveOnDisk > 0 && c.btree.liveOnDisk > 0 && ratio(c.lsm, 'space') > ratio(c.btree, 'space');
      }),
    ).toBe(true);
  });
  it('Range scans: the B-tree reads fewer pages per scan', () => {
    const v = final(preset('Range scans'));
    expect(ratio(v.counters.btree, 'scan')).toBeLessThan(ratio(v.counters.lsm, 'scan'));
  });
});
