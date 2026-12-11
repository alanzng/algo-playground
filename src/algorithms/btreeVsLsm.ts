import type { Algorithm, CellState, Costs, LsmEntry, LsmFile, Step, StorageView, SummaryRow } from '../core/types';
import { InputError } from '../core/parse';
import { BTREE_MAX_KEYS, BTree } from './btreeModel';
import type { BEvent } from './btreeModel';
import { Lsm } from './lsmModel';
import type { Check, LEvent } from './lsmModel';

export type Op = { kind: 'put' | 'get' | 'delete'; key: number } | { kind: 'scan'; from: number; to: number };

export const MAX_OPS = 40;
const MAX_KEY = 99;

const BTREE_CODE = [
  '# B-tree: sorted pages, changed in place',
  'def put(key):',
  '    leaf = read(find_leaf(key))   # inner pages are in memory',
  '    leaf.insert(key)              # or overwrite it in place',
  '    if len(leaf.keys) > 3:        # a page holds 3 keys',
  '        split(leaf)               # divide the page, update the parent',
  '    else:',
  '        write(leaf)               # every change is a page write',
  '',
  'def split(node):',
  '    right = node.upper_half()',
  '    parent.add(right.first_key, right)',
  '    write(node, right, parent)    # a split writes several pages',
  '',
  'def delete(key):',
  '    leaf = read(find_leaf(key))',
  '    if leaf.remove(key):          # no such key: nothing to write',
  '        write(leaf)',
  '',
  'def get(key):',
  '    leaf = find_leaf(key)',
  '    return read(leaf).find(key)   # one page read',
  '',
  'def scan(a, b):',
  '    leaf = find_leaf(a)',
  '    while leaf:',
  '        page = read(leaf)',
  '        out += page.range(a, b)',
  '        if page.last_key >= b: break',
  '        leaf = leaf.next          # leaves are linked in order',
];

export const BTREE_LINE = { start: 1, put: 8, overflow: 6, split: 13, delete: 18, missing: 17, get: 22, scan: 27, done: 1 };

const LSM_CODE = [
  '# LSM-tree: buffer in memory, write sorted files',
  'def put(key, value):',
  '    memtable[key] = value         # no disk write yet',
  '    if len(memtable) >= 4:',
  '        flush()',
  '',
  'def delete(key):',
  '    put(key, TOMBSTONE)           # a delete is just a write',
  '',
  'def flush():',
  '    write_file(sorted(memtable))  # a new L0 file',
  '    if len(l0) >= 2:',
  '        compact()',
  '',
  'def compact():',
  '    files = l0 + overlapping(l1)',
  '    write_files(merge(files))     # newest wins, tombstones dropped',
  '',
  'def get(key):',
  '    for f in [memtable] + l0 + l1:',
  '        if not f.range_has(key): continue    # key range',
  '        if not f.bloom.maybe(key): continue  # Bloom filter',
  '        if hit := read_page(f, key): return hit',
  '',
  'def scan(a, b):',
  '    runs = [memtable] + l0 + [l1]  # L1 is one sorted run',
  '    sources = [r for r in runs if r.has_keys_in(a, b)]',
  '    return merge(read_pages(s, a, b) for s in sources)',
];

export const LSM_LINE = { start: 1, put: 3, delete: 8, flush: 11, compact: 17, get: 23, scan: 27, done: 1 };

const csv = (xs: string[], per = 6) =>
  xs.reduce<string[]>((rows, x, i) => {
    if (i % per === 0) rows.push(x);
    else rows[rows.length - 1] += `, ${x}`;
    return rows;
  }, []).join(',\n');

/** Mostly ascending keys, as in a log or time series, with a few late arrivals and 2 gets. */
const WRITE_HEAVY = csv([
  ...[3, 5, 6, 8, 9, 12, 11, 14, 15, 17, 18, 20, 23, 22, 25].map((k) => `put ${k}`),
  'get 14',
  ...[26, 28, 30, 31, 29, 33, 35, 36, 38].map((k) => `put ${k}`),
  'get 30',
]);
const READ_HEAVY = csv([
  ...[56, 17, 28, 24, 7, 14, 39, 1, 5, 45, 10, 15].map((k) => `put ${k}`),
  ...[48, 1, 7, 15, 44, 9, 5, 55, 17, 7, 39, 15].map((k) => `get ${k}`),
]);
const UPDATES = csv([
  ...Array.from({ length: 4 }, () => [10, 20, 30, 40, 50]).flat().map((k) => `put ${k}`),
  'get 10',
  'get 30',
], 5);

const RANGE_SCANS = csv([
  ...[29, 57, 43, 20, 45, 44, 38, 37, 49, 5, 47, 55, 10].map((k) => `put ${k}`),
  'scan 20-27',
  'scan 38-44',
  'scan 21-29',
  'scan 49-52',
]);

const parseKey = (text: string, op: string): number => {
  const n = Number(text);
  if (n < 0 || n > MAX_KEY) throw new InputError(`Key ${text} in "${op}" is outside the allowed range. Use keys from 0 to ${MAX_KEY}.`, 'ops');
  return n;
};

function parseOps(raw: string): Op[] {
  const tokens = raw
    .split(/[,\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) throw new InputError('Operations is empty. Try put 3, get 3, scan 1-9.', 'ops');
  if (tokens.length > MAX_OPS) throw new InputError(`${tokens.length} operations is too many. Keep it to ${MAX_OPS}.`, 'ops');
  return tokens.map((t): Op => {
    const simple = /^(put|get|delete)\s+(\d+)$/i.exec(t);
    if (simple) return { kind: simple[1].toLowerCase() as 'put' | 'get' | 'delete', key: parseKey(simple[2], t) };
    const scan = /^scan\s+(\d+)\s*[-–]\s*(\d+)$/i.exec(t);
    if (scan) {
      const from = parseKey(scan[1], t);
      const to = parseKey(scan[2], t);
      if (from > to) throw new InputError(`"${t}" runs backwards: ${from} is bigger than ${to}. Write scan ${to}-${from}.`, 'ops');
      return { kind: 'scan', from, to };
    }
    throw new InputError(`"${t}" isn't an operation. Use put k, get k, delete k or scan a-b, with k from 0 to ${MAX_KEY}.`, 'ops');
  });
}

const opLabel = (op: Op) => (op.kind === 'scan' ? `scan ${op.from}-${op.to}` : `${op.kind} ${op.key}`);
const pg = (n: number) => `${n} page${n === 1 ? '' : 's'}`;
const ratio = {
  wa: (c: Costs) => (c.writes > 0 ? (c.pagesWritten * 3) / c.writes : 0),
  get: (c: Costs) => (c.gets > 0 ? c.getReads / c.gets : 0),
  scan: (c: Costs) => (c.scans > 0 ? c.scanReads / c.scans : 0),
  space: (c: Costs) => (c.liveOnDisk > 0 ? c.slotsOnDisk / c.liveOnDisk : 0),
};
/** A side's own space amplification, as its counters on the stage show it ('—' until it has a live key on disk). */
const spaceText = (c: Costs) => (c.liveOnDisk > 0 ? `${ratio.space(c).toFixed(1)}×` : '—');

function summarise(b: Costs, l: Costs): SummaryRow[] {
  const rows: SummaryRow[] = [];
  const add = (metric: string, f: (c: Costs) => number, suffix: string) => {
    const bs = f(b).toFixed(1);
    const ls = f(l).toFixed(1);
    rows.push({ metric, btree: bs + suffix, lsm: ls + suffix, winner: bs === ls ? 'tie' : Number(bs) < Number(ls) ? 'btree' : 'lsm' });
  };
  // Writes still in the LSM's memtable aren't paid for yet: with nothing on disk the row would be a false win.
  if (b.writes > 0 && l.pagesWritten > 0) add('Write amplification', ratio.wa, '×');
  if (b.gets > 0) add('Pages read per get', ratio.get, '');
  if (b.scans > 0) add('Pages per scan', ratio.scan, '');
  if (b.liveOnDisk > 0 && l.liveOnDisk > 0) add('Space amplification', ratio.space, '×');
  return rows;
}

/** Slots on disk and live keys with a file entry, for the structure as drawn (files newest first). */
function diskStats(mem: LsmEntry[], l0: LsmFile[], l1: LsmFile[]) {
  const files = [...l0, ...l1];
  const newest = new Map<number, boolean>();
  for (const e of mem) newest.set(e.key, e.tombstone);
  for (const f of files) for (const e of f.entries) if (!newest.has(e.key)) newest.set(e.key, e.tombstone);
  const onDisk = new Set(files.flatMap((f) => f.entries.map((e) => e.key)));
  return {
    slotsOnDisk: files.reduce((n, f) => n + Math.ceil(f.entries.length / 3) * 3, 0),
    liveOnDisk: [...onDisk].filter((k) => newest.get(k) === false).length,
  };
}

/** Stale flags for the structure as drawn: a file entry is stale when the memtable or a newer file holds its key. */
function markStale(memtable: LsmEntry[], l0: LsmFile[], l1: LsmFile[]): Pick<StorageView, 'memtable' | 'l0' | 'l1'> {
  const newer = new Set(memtable.map((e) => e.key));
  const mark = (f: LsmFile): LsmFile => ({
    id: f.id,
    entries: f.entries.map((e) => ({ key: e.key, tombstone: e.tombstone, ...(newer.has(e.key) ? { stale: true } : {}) })),
  });
  const marked = l0.map((f) => {
    const out = mark(f);
    for (const e of f.entries) newer.add(e.key);
    return out;
  });
  return { memtable, l0: marked, l1: l1.map(mark) };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const andList = (xs: (string | number)[]) =>
  xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
const upFirst = (t: string) => t[0].toUpperCase() + t.slice(1);

const winnerName = { btree: 'B-tree wins', lsm: 'LSM-tree wins', tie: 'a tie' };

/** What the run did that explains the final ratios, gathered while stepping. */
interface RunStats {
  splits: number;
  /** Deletes of a key the B-tree didn't have: a leaf read, no write. */
  missing: number;
  /** Keys in the B-tree leaves its scans read, counted when read. */
  scanLeafKeys: number;
  flushes: number;
  flushPages: number;
  compactions: number;
  compactPages: number;
  falsePositives: number;
  /** LSM gets that read no page (memtable, key ranges and Bloom filters answered). */
  freeGets: number;
  sources: number;
  /** LSM scans that took keys from the memtable. */
  memScans: number;
  /** LSM writes since the last flush: still in the memtable, not yet paid for on disk. */
  pending: number;
}

/** One clause per summary row saying why it came out as it did, from the run's own numbers. */
function reason(r: SummaryRow, b: Costs, l: Costs, st: RunStats, files: LsmFile[]): string {
  switch (r.metric) {
    case 'Write amplification': {
      const changed = b.writes - st.missing;
      const extra = b.pagesWritten - changed;
      const bt =
        (st.missing === 0 ? 'the B-tree rewrote a page on every write' : `the B-tree rewrote a page on ${changed} of its ${b.writes} writes`) +
        (extra > 0 ? ` (+${pg(extra)} from ${plural(st.splits, 'split', 'splits')})` : '');
      const lsm =
        `the LSM wrote in batches: ${plural(st.flushes, 'flush', 'flushes')} (${pg(st.flushPages)})` +
        (st.compactions > 0 ? ` and ${plural(st.compactions, 'compaction', 'compactions')} (${pg(st.compactPages)})` : '');
      return `${bt}, while ${lsm}`;
    }
    case 'Pages read per get': {
      const reads = l.getReads;
      if (reads === 0) return 'each B-tree get read 1 leaf page, while the LSM answered every get from memory (memtable, key ranges and Bloom filters)';
      const why = [
        st.falsePositives > 0 ? `${st.falsePositives} of those reads ${st.falsePositives === 1 ? 'was a Bloom false positive' : 'were Bloom false positives'}` : '',
        st.freeGets > 0 ? `${plural(st.freeGets, 'get', 'gets')} read nothing` : '',
      ].filter(Boolean);
      return `each B-tree get read 1 leaf page, while the LSM read ${pg(reads)} for ${plural(l.gets, 'get', 'gets')}${why.length ? `; ${why.join(', and ')}` : ''}`;
    }
    case 'Pages per scan': {
      const bt = `the B-tree's scans read ${pg(b.scanReads)} along its linked leaves`;
      const lsm = `the LSM's scans merged ${plural(st.sources, 'source', 'sources')} and read ${pg(l.scanReads)}`;
      if (r.winner === 'btree') return `${bt}, while ${lsm} (Bloom filters can't help with ranges)`;
      if (r.winner === 'tie') return `${bt}, and ${lsm}`;
      const why = [
        st.splits > 0 && b.scanReads > 0 && st.scanLeafKeys < b.scanReads * 3 ? "the B-tree's leaves are part-empty after 2 + 2 splits" : '',
        st.memScans > 0 ? 'the LSM took keys from its memtable for free' : '',
        l.scanReads === 0 && st.memScans === 0 ? 'no LSM file page fell in range' : '',
      ].filter(Boolean);
      return `${why.length ? `${andList(why)}: ` : ''}${bt}, while ${lsm}`;
    }
    default: {
      const empty = b.slotsOnDisk - b.liveKeys;
      const entries = files.flatMap((f) => f.entries);
      const stale = entries.filter((e) => e.stale).length;
      const tombs = entries.filter((e) => e.tombstone && !e.stale).length;
      const slack = l.slotsOnDisk - entries.length;
      const parts = [
        stale > 0 ? plural(stale, 'stale copy', 'stale copies') : '',
        tombs > 0 ? plural(tombs, 'tombstone', 'tombstones') : '',
        slack > 0 ? plural(slack, 'empty slot', 'empty slots') : '',
      ].filter(Boolean);
      const bt = empty > 0 ? `the B-tree's part-full pages leave ${plural(empty, 'slot', 'slots')} empty` : "the B-tree's pages are full";
      const lsm = parts.length > 0 ? `the LSM's files hold ${andList(parts)}` : "the LSM's files hold no stale copies, tombstones or empty slots";
      return `${bt}, while ${lsm}`;
    }
  }
}

/** The final caption: each row's winner and why, then what the LSM hasn't paid for yet. */
function finalCaption(rows: SummaryRow[], b: Costs, l: Costs, st: RunStats, files: LsmFile[]): string {
  const said = rows.map((r) =>
    r.winner === 'tie' ? `${r.metric}: a tie; ${reason(r, b, l, st, files)}.` : `${r.metric}: ${winnerName[r.winner]}, because ${reason(r, b, l, st, files)}.`,
  );
  const n = st.pending;
  if (b.writes > 0 && l.pagesWritten === 0)
    said.push(
      `Write amplification isn't compared: the LSM hasn't written to disk yet, so its ${n === 1 ? "1 write in the memtable hasn't" : `${n} writes in the memtable haven't`} been paid for.`,
    );
  else if (n > 0) said.push(`${n === 1 ? "1 write is still in the memtable and hasn't" : `${n} writes are still in the memtable and haven't`} been paid for yet.`);
  return rows.length === 0 ? `Nothing to compare yet. ${said.join(' ')}` : said.join(' ');
}

export const btreeVsLsm: Algorithm<Op[]> = {
  id: 'btree-vs-lsm',
  name: 'B-tree vs LSM-tree',
  category: 'Databases',
  difficulty: 'Medium',
  complexity: { time: 'B-tree O(log n) · LSM O(1) amortised write', space: 'O(n)' },
  summary: 'Run one workload through a B-tree and an LSM-tree side by side and compare what each pays for writes, reads and space.',
  idea: [
    'Both store sorted keys on disk in pages. They differ in when they pay: a B-tree pays on every write; an LSM-tree pays later, in compaction, and on reads.',
    'Watch the counters: write amplification, pages read per get, pages per scan, space amplification.',
    'Both keep their index in memory (B-tree inner pages; LSM Bloom filters and key ranges), so pages read means data pages only.',
    'Leveled compaction (shown here) keeps reads and space low. Tiered compaction merges less often: fewer writes, but more files to read and more space.',
    'Real systems: LSM in RocksDB, Cassandra, LevelDB; B-tree (strictly a B+ tree) in Postgres, MySQL InnoDB, SQLite.',
    'Both use a write-ahead log for crash safety, so it is left out here. Bloom filters are explained on the Bloom Filter page.',
  ],
  code: BTREE_CODE,
  codeTabs: [
    { label: 'B-tree', code: BTREE_CODE },
    { label: 'LSM-tree', code: LSM_CODE },
  ],
  fields: [
    {
      key: 'ops',
      label: 'Operations',
      defaultValue: WRITE_HEAVY,
      hint: 'put k, get k, delete k, scan a-b · keys 0–99 · up to 40',
      multiline: true,
      inputMode: 'text',
    },
  ],
  presets: [
    { label: 'Write-heavy', values: { ops: WRITE_HEAVY } },
    { label: 'Read-heavy', values: { ops: READ_HEAVY } },
    { label: 'Updates', values: { ops: UPDATES } },
    { label: 'Range scans', values: { ops: RANGE_SCANS } },
  ],
  legend: {
    active: 'Written to disk',
    compare: 'Read from disk',
    window: 'Checked in memory',
    dim: 'Skipped (range or Bloom filter)',
    found: 'Key found',
  },
  parse: (raw) => parseOps(raw.ops ?? ''),
  run: (ops) => {
    const bt = new BTree();
    const ls = new Lsm();
    const steps: Step[] = [];
    const empty = { states: {} as Partial<Record<string, CellState>>, notes: {} as Partial<Record<string, string>> };

    const push = (
      view: Omit<StorageView, 'kind' | 'reserve'>,
      tab: number,
      line: number,
      caption: string,
      vars: Step['vars'],
    ) => {
      steps.push({
        view: { kind: 'storage', ...view, reserve: { btreeLevels: 0, btreeWidths: [], l0Files: 0, l1Files: 0 } },
        tab,
        line,
        caption,
        vars,
      });
    };
    const structure = () => ({ btree: bt.levels(), memtable: ls.memtable(), l0: ls.l0(), l1: ls.l1() });
    const st: RunStats = {
      splits: 0, missing: 0, scanLeafKeys: 0, flushes: 0, flushPages: 0, compactions: 0, compactPages: 0,
      falsePositives: 0, freeGets: 0, sources: 0, memScans: 0, pending: 0,
    };
    const actingVars = (op: string, side: 'B-tree' | 'LSM-tree', c: Costs) => ({
      op,
      side,
      pagesWritten: c.pagesWritten,
      pagesRead: c.pagesRead,
      space: spaceText(c),
    });

    push(
      { focus: 'both', ...structure(), ...empty, counters: { btree: bt.costs(), lsm: ls.costs() } },
      0,
      BTREE_LINE.start,
      `Both structures start empty. Each operation runs on the B-tree first, then the LSM-tree, and every page read or written is counted.`,
      { op: 'start', side: 'both' },
    );

    for (const op of ops) {
      const label = opLabel(op);

      // ---- B-tree side ----
      const bPre = bt.costs();
      const bPreLevels = bt.levels();
      const range = op.kind === 'scan' ? `${op.from}-${op.to}` : '';
      const bEvents: BEvent[] =
        op.kind === 'scan' ? bt.scan(op.from, op.to) : bt[op.kind](op.key);
      const lsmBefore = ls.costs();
      let cumWritten = 0;
      let splits = 0;
      for (const ev of bEvents) {
        cumWritten += ev.written.length;
        const states: Partial<Record<string, CellState>> = {};
        const notes: Partial<Record<string, string>> = {};
        for (const id of ev.path) states[`b${id}`] = 'window';
        for (const id of ev.read) states[`b${id}`] = ev.kind === 'get' && ev.found ? 'found' : 'compare';
        for (const id of ev.written) states[`b${id}`] = 'active';
        let caption: string;
        let line = BTREE_LINE.put;
        const leaf = ev.read[0] !== undefined ? `b${ev.read[0]}` : '';
        switch (ev.kind) {
          case 'insert':
            caption =
              ev.written.length > 0
                ? `Put ${ev.key}: read leaf page ${leaf}, add the key, write the page back. Cost: ${pg(ev.read.length)} read, ${pg(ev.written.length)} written.`
                : `Put ${ev.key}: leaf page ${leaf} is full (${BTREE_MAX_KEYS} keys max), so the insert forces a split. Cost so far: ${pg(ev.read.length)} read; the split pays the writes.`;
            if (ev.written.length === 0) line = BTREE_LINE.overflow;
            break;
          case 'overwrite':
            caption = `Put ${ev.key}: the key is already there, so leaf page ${leaf} is read and rewritten in place. Cost: ${pg(ev.read.length)} read, ${pg(ev.written.length)} written.`;
            break;
          case 'split': {
            st.splits++;
            // written = [left half, right half] plus the parent that gains a key, or a new root
            const [, , up] = ev.written;
            const newRoot = up !== undefined && !bPreLevels.some((lvl) => lvl.some((n) => n.id === up));
            const verb = splits++ === 0 ? 'copied' : 'moved';
            caption = newRoot
              ? `Split: the page divides in two and key ${ev.promoted} is ${verb} up into a new root, so the tree grows a level. This split writes ${pg(ev.written.length)}.`
              : `Split: the page divides in two and key ${ev.promoted} is ${verb} up to the parent. This split writes ${pg(ev.written.length)}.`;
            line = BTREE_LINE.split;
            ev.written.forEach((id, i) => {
              notes[`b${id}`] = i < 2 ? 'split' : newRoot ? 'new root' : `+${ev.promoted}`;
            });
            break;
          }
          case 'delete':
            caption = `Delete ${ev.key}: read leaf page ${leaf}, remove the key, write the page back. Cost: ${pg(ev.read.length)} read, ${pg(ev.written.length)} written.`;
            line = BTREE_LINE.delete;
            break;
          case 'missing':
            st.missing++;
            caption = `Delete ${ev.key}: not in the tree, but leaf page ${leaf} is still read to find out. Cost: 1 page read, none written.`;
            line = BTREE_LINE.missing;
            notes[leaf] = 'not here';
            break;
          case 'get':
            caption = `Get ${ev.key}: ${ev.path.length > 0 ? 'walk the inner pages in memory, then read one leaf page.' : 'the root is a leaf, so read that one page.'} ${ev.found ? 'Found it' : 'Not found'}. Cost: 1 page read.`;
            line = BTREE_LINE.get;
            notes[leaf] = ev.found ? 'hit' : 'miss';
            break;
          default: {
            const leaves = new Map(bt.levels().flat().map((n) => [n.id, n.keys.length]));
            for (const id of ev.read) st.scanLeafKeys += leaves.get(id) ?? 0;
            caption = `Scan ${range}: ${ev.path.length > 0 ? 'find the first leaf in memory, then follow the leaf links.' : 'the root is a leaf, so read it and stop.'} Cost: ${pg(ev.read.length)} read, ${ev.keys!.length} key${ev.keys!.length === 1 ? '' : 's'} returned.`;
            line = BTREE_LINE.scan;
          }
        }
        const post = bt.costs();
        let counters: Costs = { ...post, pagesWritten: bPre.pagesWritten + cumWritten };
        let tree = bt.levels();
        if (ev.kind === 'insert' && ev.written.length === 0) {
          // The overflow insert has not split anything yet: show the old tree with the full leaf.
          tree = bPreLevels.map((lvl) =>
            lvl.map((n) => (n.id === ev.read[0] ? { id: n.id, keys: [...n.keys, ev.key!].sort((a, b) => a - b) } : n)),
          );
          counters = { ...bPre, pagesRead: post.pagesRead };
        }
        push(
          { focus: 'btree', op: label, ...structure(), btree: tree, states, notes, counters: { btree: counters, lsm: lsmBefore } },
          0,
          line,
          caption,
          actingVars(label, 'B-tree', counters),
        );
      }
      const bAfter = bt.costs();

      // ---- LSM side ----
      const pre = { mem: ls.memtable(), l0: ls.l0(), l1: ls.l1(), costs: ls.costs() };
      const lEvents: LEvent[] =
        op.kind === 'scan' ? ls.scan(op.from, op.to) : ls[op.kind](op.key);
      const postL0 = ls.l0();
      const postL1 = ls.l1();
      const post = ls.costs();
      const allFiles = (): LsmFile[] => [...postL0, ...postL1];
      let memWithKey: LsmEntry[] = [];
      if (op.kind === 'put' || op.kind === 'delete') {
        memWithKey = [...pre.mem.filter((e) => e.key !== op.key), { key: op.key, tombstone: op.kind === 'delete' }].sort((a, b) => a.key - b.key);
      }
      // Where the key's newest disk copy was before this op, and whether the memtable already held it.
      const opKey = op.kind === 'scan' ? undefined : op.key;
      const inMem = pre.mem.some((e) => e.key === opKey);
      let onDisk: { file: string; tombstone: boolean } | undefined;
      for (const f of [...pre.l0, ...pre.l1]) {
        const e = f.entries.find((x) => x.key === opKey);
        if (e && !onDisk) onDisk = { file: f.id, tombstone: e.tombstone };
      }
      if (op.kind !== 'scan' && op.kind !== 'get') st.pending++;
      let lWritten = 0;
      let lRead = 0;
      lEvents.forEach((ev, i) => {
        const more = i < lEvents.length - 1;
        const states: Partial<Record<string, CellState>> = {};
        const notes: Partial<Record<string, string>> = {};
        let caption: string;
        let line = LSM_LINE.put;
        let struct: Pick<StorageView, 'memtable' | 'l0' | 'l1'> = { memtable: ls.memtable(), l0: postL0, l1: postL1 };
        const filePages = (id: string, entries?: LsmEntry[]) => {
          const n = entries ? entries.length : (allFiles().find((f) => f.id === id)?.entries.length ?? 0);
          return Math.ceil(n / 3);
        };
        if (ev.kind === 'memtable') {
          const del = op.kind === 'delete';
          const k = ev.key!;
          states.mem = 'window';
          notes.mem = del ? 'tombstone' : 'put';
          const cost = del
            ? `Delete ${k}: files can't change, so a tombstone goes into the memtable. Cost: no disk write yet.`
            : `Put ${k}: goes into the memtable in memory. Cost: no disk write yet.`;
          const copy = onDisk && (onDisk.tombstone ? `the tombstone for ${k} in ${onDisk.file}` : `the copy of ${k} in ${onDisk.file}`);
          let extra: string;
          if (inMem) extra = `It replaces the memtable's earlier entry for ${k}, which never reaches disk.`;
          else if (copy) extra = `${upFirst(copy)} is now stale but still takes space until compaction.`;
          else extra = del ? `The LSM doesn't check whether ${k} exists: a delete is a blind write.` : '';
          caption = extra ? `${cost} ${extra}` : cost;
          line = del ? LSM_LINE.delete : LSM_LINE.put;
          if (more) struct = { memtable: memWithKey, l0: pre.l0, l1: pre.l1 };
        } else if (ev.kind === 'flush') {
          const id = ev.written[0];
          const pages = filePages(id, memWithKey);
          lWritten += pages;
          st.flushes++;
          st.flushPages += pages;
          st.pending = 0;
          states[id] = 'active';
          notes[id] = 'flush';
          const older = memWithKey.filter((e) => [...pre.l0, ...pre.l1].some((f) => f.entries.some((x) => x.key === e.key))).map((e) => e.key);
          const tombs = memWithKey.filter((e) => e.tombstone).length;
          caption = [
            `The memtable is full (${memWithKey.length} keys), so it flushes to a new file ${id}. Cost: ${pg(pages)} written.`,
            older.length > 0 ? `Older copies of ${andList(older)} stay on disk as stale entries until compaction.` : '',
            tombs > 0 ? `Its ${plural(tombs, 'tombstone takes', 'tombstones take')} space too.` : '',
          ].filter(Boolean).join(' ');
          line = LSM_LINE.flush;
          if (more) struct = { memtable: [], l0: [{ id, entries: memWithKey.map((e) => ({ ...e })) }, ...pre.l0], l1: pre.l1 };
        } else if (ev.kind === 'compact') {
          const written = ev.written.reduce((s, id) => s + filePages(id), 0);
          lWritten += written;
          lRead += ev.read.length;
          st.compactions++;
          st.compactPages += written;
          for (const id of ev.written) {
            states[id] = 'active';
            notes[id] = 'merged';
          }
          const dropped = [
            ev.staleDropped ? plural(ev.staleDropped, 'stale copy', 'stale copies') : '',
            ev.tombstonesDropped ? plural(ev.tombstonesDropped, 'tombstone', 'tombstones') : '',
          ].filter(Boolean).join(' and ');
          const cost = `Cost: ${pg(ev.read.length)} read, ${pg(written)} written, the price of fewer files and less space.`;
          caption =
            ev.written.length === 0
              ? `Compaction merges ${ev.inputs!.join(', ')}: every key was deleted, so nothing is written and it dropped ${dropped}. ${cost}`
              : `Compaction merges ${ev.inputs!.join(', ')} into ${ev.written.join(', ')}. The newest copy of each key wins, ${dropped ? `so it dropped ${dropped}` : 'and no key had an older copy to drop'}. ${cost}`;
          line = LSM_LINE.compact;
        } else if (ev.kind === 'get') {
          const checks = ev.checks as Check[];
          const sentences: string[] = [];
          let outcome = `Not found anywhere.`;
          for (const c of checks) {
            if (c.where === 'mem') {
              states.mem = c.result === 'hit' ? 'found' : 'window';
              notes.mem = c.result === 'hit' ? 'hit' : c.result === 'tombstone' ? 'tombstone' : 'miss';
              if (c.result === 'hit') outcome = 'Found in the memtable.';
              if (c.result === 'tombstone') outcome = 'Found a tombstone in the memtable, so the key is deleted.';
              continue;
            }
            const pageKey = `${c.where}:${'page' in c ? c.page : 0}`;
            switch (c.result) {
              case 'range':
                states[c.where] = 'dim';
                notes[c.where] = 'range: no';
                break;
              case 'bloom-no':
                states[c.where] = 'dim';
                notes[c.where] = 'bloom: no';
                break;
              case 'false-positive':
                states[pageKey] = 'compare';
                notes[c.where] = 'bloom: maybe → wasted read';
                sentences.push(`Bloom filter said maybe, but ${ev.key} isn't in ${c.where}: a wasted page read.`);
                break;
              case 'hit':
                states[pageKey] = 'found';
                notes[c.where] = 'hit';
                outcome = `Found in ${c.where}.`;
                break;
              case 'tombstone':
                states[pageKey] = 'compare';
                notes[c.where] = 'tombstone';
                outcome = `Found a tombstone in ${c.where}, so the key is deleted.`;
                break;
            }
          }
          const reads = ev.read.length;
          st.falsePositives += checks.filter((c) => c.result === 'false-positive').length;
          if (reads === 0) st.freeGets++;
          caption = `Get ${ev.key}: ${[...sentences, outcome].join(' ')} Cost: ${pg(reads)} read.`;
          line = LSM_LINE.get;
        } else {
          const reads = ev.read.length;
          for (const r of ev.read) states[`${r.file}:${r.page}`] = 'compare';
          states.mem = 'window';
          for (const f of allFiles()) if (!ev.read.some((r) => r.file === f.id)) states[f.id] = 'dim';
          st.sources += ev.sources!;
          if (op.kind === 'scan' && pre.mem.some((e) => e.key >= op.from && e.key <= op.to)) st.memScans++;
          const returned = `${ev.keys!.length} key${ev.keys!.length === 1 ? '' : 's'} returned`;
          caption =
            ev.sources === 0
              ? `Scan ${range}: no disk page and no memtable key falls in ${range}, so there is nothing to read. Cost: ${pg(0)} read, ${returned}.`
              : `Scan ${range}: merged ${ev.sources} source${ev.sources === 1 ? '' : 's'}. Bloom filters can't help with ranges, so every overlapping page is read. Cost: ${pg(reads)} read, ${returned}.`;
          line = LSM_LINE.scan;
        }
        struct = markStale(struct.memtable, struct.l0, struct.l1);
        const counters: Costs = {
          ...(ev.kind === 'get' || ev.kind === 'scan' ? post : { ...post, pagesWritten: pre.costs.pagesWritten + lWritten, pagesRead: pre.costs.pagesRead + lRead }),
          ...diskStats(struct.memtable, struct.l0, struct.l1),
        };
        push({ focus: 'lsm', op: label, btree: bt.levels(), ...struct, states, notes, counters: { btree: bAfter, lsm: counters } }, 1, line, caption, actingVars(label, 'LSM-tree', counters));
      });
    }

    const bc = bt.costs();
    const lc = ls.costs();
    const summary = summarise(bc, lc);
    const caption = finalCaption(summary, bc, lc, st, [...ls.l0(), ...ls.l1()]);
    push(
      { focus: 'both', op: undefined, ...structure(), ...empty, counters: { btree: bc, lsm: lc }, summary },
      0,
      BTREE_LINE.done,
      caption,
      { op: 'done', side: 'both', writes: bc.writes },
    );

    const btreeLevels = Math.max(...steps.map((s) => (s.view as StorageView).btree.length));
    const reserve = {
      btreeLevels,
      btreeWidths: Array.from({ length: btreeLevels }, (_, d) =>
        Math.max(...steps.map((s) => {
          const tree = (s.view as StorageView).btree;
          return tree[tree.length - 1 - d]?.length ?? 0;
        })),
      ),
      l0Files: Math.max(...steps.map((s) => (s.view as StorageView).l0.length)),
      l1Files: Math.max(...steps.map((s) => (s.view as StorageView).l1.length)),
    };
    for (const s of steps) (s.view as StorageView).reserve = reserve;
    return steps;
  },
};
