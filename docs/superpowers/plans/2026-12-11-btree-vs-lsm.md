# B-tree vs LSM-tree Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "B-tree vs LSM-tree" page (new Databases category) that runs one workload through both structures side by side with live I/O counters, so interview candidates can see the write, read and space trade-offs.

**Architecture:** Two pure, testable storage models with page-level cost counting (`btreeModel.ts`, `lsmModel.ts`), each operation returning the events worth a step. The algorithm (`btreeVsLsm.ts`) parses the operation list, drives both models and turns their events into `Step`s carrying a new `StorageView`. A new `StorageStage` draws both sides, and `CodePanel` gains optional tabs so each side has its own Python.

**Tech Stack:** React 19, TypeScript, Vite, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-11-btree-vs-lsm-design.md`

## Global Constraints

- Page = 3 entry slots, on both sides. A B-tree node is one page. An LSM file of n entries is ⌈n/3⌉ pages; page p holds entries `3p..3p+2`.
- In memory (0 pages read): the LSM memtable, LSM Bloom filters and file key ranges, and B-tree inner pages. Inner pages are still *written* when they change.
- `slotsOnDisk`: B-tree = every node (inner included) × 3. LSM = Σ over files of ⌈n/3⌉ × 3. The memtable never counts. (*Plan's call*: page slots on both sides, so the units match; the spec's anti-goal forbids unlike units.)
- Write amplification = `pagesWritten × 3 / writes` (puts + deletes). Read cost per get = `getReads / gets`. Pages per scan = `scanReads / scans`. Space amplification = `slotsOnDisk / liveKeys`. Lower wins. Equal when the values match to 1 decimal → `'tie'`.
- B+ tree: max 3 keys per node. A leaf with 4 keys splits into 2 + 2 and copies the right leaf's first key up. An inner node with 4 keys splits into left 2 keys, pushes `keys[2]` up and keeps right 1 key. No merging on delete; an empty leaf stays.
- LSM tunables (one value for the whole page; may be retuned in Task 4 only, never per preset): `MEMTABLE_SIZE = 4`, `L0_TRIGGER = 2`, `BLOOM_BITS = 8`, `BLOOM_K = 2`. Bloom indexes come from `indexesFor(String(key), BLOOM_BITS, BLOOM_K)` in `src/algorithms/bloomMath.ts`.
- Compaction: inputs = every L0 file plus every L1 file that overlaps `[min, max]` over all L0 entries. Newest version wins (L0 newest first, then L1). Drop tombstones. Output = new L1 files of up to 3 entries. Untouched L1 files stay.
- Keys are integers 0–99. At most 40 operations. Operations are separated by commas or newlines: `put k`, `get k`, `delete k`, `scan a-b` (en dash `–` accepted too), case-insensitive. Errors are `InputError(message, 'ops')`.
- Each operation runs on the B-tree first, then the LSM-tree. One step only ever talks about one side, except the start and final steps (`focus: 'both'`).
- Shared `STATE_MARK` and `LABELS` in `Legend.tsx` stay unchanged. State mapping for this page: `active` written to disk, `compare` read from disk, `window` walked in memory (B-tree inner path, LSM memtable), `dim` skipped (range or Bloom "no"), `found` key found. Legend overrides: `active: 'Written to disk'`, `compare: 'Read from disk'`, `window: 'Checked in memory'`, `dim: 'Skipped (range or Bloom filter)'`, `found: 'Key found'`.
- Stage height is fixed for a run. Sides stack (B-tree above LSM) below 640px of stage width (container query). No horizontal scroll at a 320px viewport.
- Commit messages: Conventional Commits, scope `databases` (Task 5 uses `ui`).

## Review Focus

- **Updates to keys that are already in the memtable:** the LSM overwrites in memory (no new disk entry, no stale entry). The B-tree rewrites the leaf. Test in Task 2.
- **Delete of a missing key, and get after delete:** the B-tree reads the leaf and writes nothing. The LSM still writes a tombstone, and a later get stops at the tombstone with "not found". Tests in Tasks 1 and 2.
- **Scans with no keys in range (`scan 50-60` on keys below 10) and reversed ranges (`scan 8-2`):** an empty result is not an error. A reversed range is an `InputError` naming both numbers. Tests in Tasks 1, 2 and 3.
- **A workload with no gets, no scans or no live keys:** the summary omits that metric's row (no `NaN`, no `Infinity`). Test in Task 3.
- **40 operations of random puts at a 320px viewport:** the tallest B-tree and the longest L1 row fit without horizontal scroll, and the stage never changes height. Browser check in Task 5.

---

### Task 1: B+ tree model with cost counting

**Files:**
- Modify: `src/core/types.ts` (add `Costs`)
- Create: `src/algorithms/btreeModel.ts`
- Test: `src/algorithms/btreeModel.test.ts`

**Interfaces:**
- Produces (in `types.ts`):
  ```ts
  export interface Costs { writes: number; gets: number; scans: number; pagesWritten: number; pagesRead: number; getReads: number; scanReads: number; slotsOnDisk: number; liveKeys: number }
  ```
- Produces (in `btreeModel.ts`):
  ```ts
  export const BTREE_MAX_KEYS = 3;
  export interface BEvent {
    kind: 'insert' | 'overwrite' | 'delete' | 'missing' | 'split' | 'get' | 'scan';
    key?: number;
    path: number[];       // inner node ids walked (in memory), root first
    read: number[];       // node ids read from disk
    written: number[];    // node ids written (new nodes included)
    promoted?: number;    // split only: the key sent to the parent
    found?: boolean;      // get only
    keys?: number[];      // scan only: keys returned
  }
  export class BTree {
    put(key: number): BEvent[];      // [insert|overwrite, ...split events bottom-up]
    delete(key: number): BEvent[];   // [delete|missing]
    get(key: number): BEvent[];      // [get]
    scan(from: number, to: number): BEvent[]; // [scan]
    levels(): { id: number; keys: number[] }[][]; // root level first, nodes left to right
    keys(): number[];                // all leaf keys, ascending
    costs(): Costs;
  }
  ```

- [ ] **Step 1: Write the failing tests**

```ts
describe('btree model', () => {
  it('stays sorted, balanced and within 3 keys per node after random puts and deletes', () => {
    // seeded loop (makeRng from src/core/random.ts), 200 ops over keys 0..99, check after each:
    // keys() equals the sorted reference Set; every node has ≤ 3 keys; every leaf is at the same depth.
  });
  it('a put into a non-full leaf reads 1 page and writes 1 page', () => {
    const t = new BTree(); t.put(5);
    const before = t.costs(); t.put(7);
    expect(t.costs().pagesRead - before.pagesRead).toBe(1);
    expect(t.costs().pagesWritten - before.pagesWritten).toBe(1);
  });
  it('the 4th key splits the leaf 2 + 2 and writes left, right and the new root', () => {
    const t = new BTree(); [1, 2, 3].forEach((k) => t.put(k));
    const ev = t.put(4);
    expect(ev.map((e) => e.kind)).toEqual(['insert', 'split']);
    expect(ev[1].promoted).toBe(3);
    expect(t.levels().map((l) => l.map((n) => n.keys))).toEqual([[[3]], [[1, 2], [3, 4]]]);
    expect(ev[1].written).toHaveLength(3);
  });
  it('a get always reads exactly 1 page, found or not', () => { /* 10 puts, then get present and absent: getReads +1 each */ });
  it('a scan reads the first leaf and follows links until past the end', () => {
    // keys 1..9 inserted ascending → leaves [1,2][3,4][5,6][7,8,9]; scan(3, 6) reads 2 leaves and returns [3,4,5,6]
  });
  it('a scan with nothing in range returns no keys and reads 1 leaf', () => {});
  it('deleting a missing key reads the leaf and writes nothing', () => {});
  it('slotsOnDisk counts inner pages too', () => { /* after the 4-key split: 3 nodes → 9 */ });
});
```

- [ ] **Step 2: Run `npx vitest run src/algorithms/btreeModel.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `Costs` and `BTree`.** Nodes live in a `Map<number, Node>` with stable incrementing ids, `children: number[]` (empty for leaves) and `next?: number` for leaf links. Counters update as each event is produced. Read the leaf once per put/delete/get. `liveKeys` = leaf key count.
- [ ] **Step 4: Run the test file.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(databases): add B+ tree model with page cost counting`

### Task 2: Leveled LSM model with Bloom filters

**Files:**
- Modify: `src/core/types.ts` (add `LsmEntry`, `LsmFile`)
- Create: `src/algorithms/lsmModel.ts`
- Test: `src/algorithms/lsmModel.test.ts`

**Interfaces:**
- Consumes: `Costs` (Task 1), `indexesFor` from `bloomMath.ts`.
- Produces (in `types.ts`):
  ```ts
  export interface LsmEntry { key: number; tombstone: boolean; stale?: boolean }
  export interface LsmFile { id: string; entries: LsmEntry[] }   // id 'f1', 'f2', ...
  ```
- Produces (in `lsmModel.ts`):
  ```ts
  export const MEMTABLE_SIZE = 4, L0_TRIGGER = 2, BLOOM_BITS = 8, BLOOM_K = 2;
  export type Check =
    | { where: 'mem'; result: 'hit' | 'tombstone' | 'absent' }
    | { where: string /* file id */; result: 'range' | 'bloom-no' | 'false-positive' | 'hit' | 'tombstone'; page?: number };
  export interface LEvent {
    kind: 'memtable' | 'flush' | 'compact' | 'get' | 'scan';
    key?: number;
    written: string[];                 // file ids created
    read: { file: string; page: number }[];
    inputs?: string[];                 // compact: file ids merged away
    checks?: Check[];                  // get only, in search order
    found?: boolean;                   // get only
    keys?: number[];                   // scan only
    sources?: number;                  // scan only: 1 (memtable) + L0 files touched + (L1 touched ? 1 : 0)
  }
  export class Lsm {
    put(key: number): LEvent[];        // [memtable, flush?, compact?]
    delete(key: number): LEvent[];     // same, with a tombstone
    get(key: number): LEvent[];        // [get]
    scan(from: number, to: number): LEvent[]; // [scan]
    memtable(): LsmEntry[];            // sorted
    l0(): LsmFile[];                   // newest first
    l1(): LsmFile[];                   // ascending by first key
    costs(): Costs;
  }
  ```
  `memtable()`, `l0()` and `l1()` return copies with `stale: true` on any entry whose key has a newer version (memtable, newer L0 file, or L0 over L1).

- [ ] **Step 1: Write the failing tests**

```ts
describe('lsm model', () => {
  it('get agrees with a reference map after random puts, deletes and gets', () => {
    // seeded, 300 ops over keys 0..30: every get's `found` matches the reference; scan(0, 99).keys equals sorted live keys
  });
  it('a put is a blind write: it reads nothing', () => {});
  it('the 4th put flushes one L0 file of 2 pages', () => {
    const l = new Lsm(); const ev = [1, 2, 3, 4].flatMap((k) => l.put(k));
    expect(ev.map((e) => e.kind)).toEqual(['memtable', 'memtable', 'memtable', 'memtable', 'flush']);
    expect(l.memtable()).toEqual([]); expect(l.l0()).toHaveLength(1);
    expect(l.costs().pagesWritten).toBe(2);
  });
  it('the 2nd L0 file triggers a compaction into L1 files of up to 3 entries', () => {});
  it('ascending keys: compaction never re-reads or rewrites old L1 files', () => {
    // put 0..23 ascending: every compact event's inputs contain only L0 files
  });
  it('overwriting a key in the memtable adds no disk entry', () => {});
  it('marks the older copy stale when a key is in L0 and L1', () => {});
  it('a tombstone stops a get with found = false, and compaction drops it', () => {});
  it('get skips files by range and Bloom filter for free, and a false positive costs 1 read', () => {
    // Find, by a loop over keys 0..99 against a fixed file set, one key whose Bloom says maybe but is absent;
    // assert its checks include { result: 'false-positive' } and getReads rose by exactly the number of maybe-reads.
  });
  it('a scan reads only pages overlapping the range and counts sources', () => {});
  it('slotsOnDisk is pages × 3 over all files, memtable excluded', () => {});
});
```

- [ ] **Step 2: Run `npx vitest run src/algorithms/lsmModel.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `Lsm`.** Each file stores its Bloom bits (`BLOOM_BITS` long, built from its entries) and its min and max key. A get checks the memtable, then L0 newest first, then the single L1 file whose range covers the key; a "maybe" reads page `⌊position / 3⌋` (or the page where the key would sit if it is absent). `liveKeys` = distinct non-tombstoned keys across all levels, newest version wins.
- [ ] **Step 4: Run the test file.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(databases): add leveled LSM model with Bloom filters`

### Task 3: The algorithm: parse, steps, view and code tabs

**Files:**
- Modify: `src/core/types.ts` (`StorageView`, `SummaryRow`, `View` union, `Step.tab`, `Algorithm.codeTabs`, `'Databases'` category)
- Create: `src/core/code.ts`
- Create: `src/algorithms/btreeVsLsm.ts`
- Modify: `src/algorithms/index.ts` (register; append `'Databases'` to `categories`)
- Modify: `src/algorithms/algorithms.test.ts` (the generic line check uses `codeFor`)
- Test: `src/algorithms/btreeVsLsm.test.ts`

**Interfaces:**
- Consumes: `BTree`, `BEvent` (Task 1); `Lsm`, `LEvent`, `Check` (Task 2).
- Produces (in `types.ts`):
  ```ts
  export interface SummaryRow { metric: string; btree: string; lsm: string; winner: 'btree' | 'lsm' | 'tie' }
  export interface StorageView {
    kind: 'storage';
    focus: 'btree' | 'lsm' | 'both';
    op?: string;                                   // e.g. "put 7"
    btree: { id: number; keys: number[] }[][];     // levels, root first
    memtable: LsmEntry[];
    l0: LsmFile[];
    l1: LsmFile[];
    /** Keys: 'b<nodeId>', 'mem', '<fileId>', '<fileId>:<page>'. */
    states: Partial<Record<string, CellState>>;
    /** Same keys; short text under a node or file, e.g. "split", "bloom: no", "bloom: maybe → wasted read", "hit". */
    notes: Partial<Record<string, string>>;
    counters: { btree: Costs; lsm: Costs };
    summary?: SummaryRow[];                        // final step only
    /** Largest sizes in this run, so the stage keeps one height. */
    reserve: { btreeLevels: number; l0Files: number; l1Files: number };
  }
  // Step gains:  tab?: number   (index into Algorithm.codeTabs; default 0)
  // Algorithm gains:  codeTabs?: { label: string; code: string[] }[]
  ```
- Produces (in `code.ts`): `export function codeFor(algo: Algorithm, step: Step): string[]` returns `algo.codeTabs[step.tab ?? 0].code` when tabs exist, else `algo.code`.
- Produces (in `btreeVsLsm.ts`): `export const btreeVsLsm: Algorithm<Op[]>`, `export type Op = { kind: 'put' | 'get' | 'delete'; key: number } | { kind: 'scan'; from: number; to: number }`, `export const MAX_OPS = 40`, `BTREE_LINE` and `LSM_LINE` (see below).

Algorithm fields: `id: 'btree-vs-lsm'`, `name: 'B-tree vs LSM-tree'`, `category: 'Databases'`, `difficulty: 'Medium'`, `complexity: { time: 'B-tree O(log n) · LSM O(1) amortised write', space: 'O(n)' }`. One field `{ key: 'ops', label: 'Operations', multiline: true, inputMode: 'text', hint: 'put k, get k, delete k, scan a-b · keys 0–99 · up to 40' }`, defaulting to the Write-heavy preset. `idea` is the spec's five bullets. `legend` is the override set from Global Constraints. `code` = the B-tree tab's code (kept for search and old callers).

Code tabs: B-tree tab with `def put`, `def split`, `def get`, `def scan`. LSM-tree tab with `def put` (memtable, delete as tombstone), `def flush`, `def compact`, `def get` (range → bloom → read page), `def scan` (merge sources). Short Python, written by the builder. Export `BTREE_LINE = { start, put, split, delete, get, scan, done }` and `LSM_LINE = { start, put, flush, compact, get, scan, done }` as line numbers into that text.

Steps: a start step (`focus: 'both'`, tab 0, `BTREE_LINE.start`). Then for each op, one step per `BEvent` (`focus: 'btree'`, tab 0), then one per `LEvent` (`focus: 'lsm'`, tab 1). Then a final step (`focus: 'both'`, `summary` set). Each step snapshots both structures and both counters. A caption names the cost when the step has one ("This split writes 3 pages."). False-positive captions say "Bloom filter said maybe, but 42 isn't in f3: a wasted page read." Scan captions on the LSM side say how many sources were merged and that Bloom filters can't help. `vars`: `op`, `side`, and the acting side's `pagesWritten`, `pagesRead`, `space`.

Summary rows (in this order, each omitted when its denominator is 0): `Write amplification` (`'2.1×'`), `Pages read per get` (`'1.0'`), `Pages per scan` (`'4.5'`), `Space amplification` (`'1.6×'`). The final caption names the winner of each shown row.

Presets: `Write-heavy`, `Read-heavy`, `Updates`, `Range scans`. Workloads are the builder's, tuned until the pinned tests below pass. If, and only if, the Range scans primary assertion can't hold under any reasonable workload, retune `MEMTABLE_SIZE`/`L0_TRIGGER` once; if it still fails, switch that test to the spec's fallback (every LSM scan merges ≥ 2 sources while the B-tree walks 1 leaf chain, and the final caption says the LSM read fewer pages but merged more sources). Note the outcome in the commit body.

- [ ] **Step 1: Write the failing tests**

```ts
const run = (ops: string) => btreeVsLsm.run(btreeVsLsm.parse({ ops }));
const final = (ops: string) => last(run(ops)).view as StorageView;
const preset = (label: string) => btreeVsLsm.presets!.find((p) => p.label === label)!.values.ops;
const ratio = (c: Costs, k: 'wa' | 'get' | 'scan' | 'space') => /* per Global Constraints */;

describe('btree vs lsm: parsing', () => {
  it('accepts commas, newlines, mixed case and an en dash', () => {
    expect(btreeVsLsm.parse({ ops: 'PUT 3,\nget 3, scan 1–5' })).toEqual([
      { kind: 'put', key: 3 }, { kind: 'get', key: 3 }, { kind: 'scan', from: 1, to: 5 }]);
  });
  it.each([
    ['pt 7', /isn't an operation/],
    ['put 100', /0.*99/],
    ['scan 8-2', /8.*2/],
    ['', /empty/i],
    [Array(41).fill('put 1').join(','), /40/],
  ])('rejects %s on the ops field', (ops, msg) => {
    expect(() => btreeVsLsm.parse({ ops })).toThrow(msg);
    try { btreeVsLsm.parse({ ops }); } catch (e) { expect((e as InputError).field).toBe('ops'); }
  });
});

describe('btree vs lsm: steps', () => {
  it('starts and ends with focus both, and runs B-tree steps before LSM steps for each op', () => {});
  it('every step line is valid for its tab', () => { /* codeFor + line range */ });
  it('reserve is the max over the run, the same on every step', () => {});
  it('omits summary rows with no gets, no scans or no live keys', () => {
    expect(final('put 1, delete 1').summary!.map((r) => r.metric)).toEqual(['Write amplification']);
  });
  it('an empty scan is fine', () => { expect(() => run('put 1, scan 50-60')).not.toThrow(); });
});

describe('btree vs lsm: presets tell their stories', () => {
  it('has the four presets in order, the first equal to the default', () => {});
  it('Write-heavy: LSM write amplification is lower', () => {
    const v = final(preset('Write-heavy'));
    expect(ratio(v.counters.lsm, 'wa')).toBeLessThan(ratio(v.counters.btree, 'wa'));
  });
  it('Read-heavy: B-tree reads per get ≤ LSM, with at least one Bloom false positive', () => {
    const steps = run(preset('Read-heavy'));
    const v = last(steps).view as StorageView;
    expect(ratio(v.counters.btree, 'get')).toBeLessThanOrEqual(ratio(v.counters.lsm, 'get'));
    expect(steps.some((s) => Object.values((s.view as StorageView).notes).some((n) => n?.includes('wasted')))).toBe(true);
  });
  it('Updates: at some step the LSM uses more space per live key than the B-tree', () => {});
  it('Range scans: the B-tree reads fewer pages per scan', () => {});
});
```

- [ ] **Step 2: Run `npx vitest run src/algorithms/btreeVsLsm.test.ts src/algorithms/algorithms.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Add the types, `codeFor`, `btreeVsLsm`, registration and the generic test change.** In `algorithms.test.ts` the "every algorithm" check uses `codeFor(algo, s).length` instead of `algo.code.length`.
- [ ] **Step 4: Tune the presets until the story tests pass, then run `npm test` and `npm run typecheck`.** Expected: all PASS. (`AlgorithmPage` won't render this view until Task 4, so typecheck may need the stage-switch branch to compile. If it does, add a temporary `null` branch for `'storage'`, which Task 4 replaces.)
- [ ] **Step 5: Commit** `feat(databases): add B-tree vs LSM-tree comparison with presets`

### Task 4: Code panel tabs

**Files:**
- Modify: `src/components/CodePanel.tsx`
- Modify: `src/components/AlgorithmPage.tsx` (pass tabs; the now-line uses `codeFor`)
- Modify: `src/styles.css` (tab styles)

**Interfaces:**
- Consumes: `codeFor`, `Algorithm.codeTabs`, `Step.tab` (Task 3).
- Produces: `CodePanel({ code, line, tabs?, tab? }: { code: string[]; line: number; tabs?: { label: string; code: string[] }[]; tab?: number })`.

Behaviour: with `tabs`, render `role="tablist"` buttons (`role="tab"`, `aria-selected`, arrow-key switching, visible focus ring, at least 24×24px). The viewed tab follows `tab` whenever `tab` changes. The user may click the other tab to read it; the running line is highlighted only on the step's own tab, and the sr-only "Running line" text always names the step's tab ("Running line 4 of LSM-tree: …"). Without `tabs`, output is unchanged.

- [ ] **Step 1: Implement the tabs, and wire `tabs={algo.codeTabs}`, `tab={step.tab ?? 0}` and the now-line through `codeFor(algo, step)`.**
- [ ] **Step 2: Run `npm run typecheck && npm test`.** Expected: PASS.
- [ ] **Step 3: In `npm run dev`, check that Binary Search's code panel looks unchanged, and that on B-tree vs LSM-tree the tab follows stepping, a click on the other tab keeps the step, and arrow keys move between tabs.**
- [ ] **Step 4: Commit** `feat(ui): add tabs to the code panel for two-part algorithms`

### Task 5: Storage stage

**Files:**
- Create: `src/components/StorageStage.tsx`
- Modify: `src/components/AlgorithmPage.tsx` (the `'storage'` branch)
- Modify: `src/styles.css` (`.storage-stage` block, container query at 640px)
- Modify: `README.md` (algorithm table row `| Databases | B-tree vs LSM-tree | B-tree O(log n) · LSM O(1) amortised write |`)

**Interfaces:**
- Consumes: `StorageView` (Task 3).
- Produces: `StorageStage({ view }: { view: StorageView })`.

Layout per the spec sketch:
- **B-tree side:** levels root first, centred. Every node is drawn as 3 slots, with empty slots shown as a dot so half-empty pages are visible. Leaf links are shown as `→`. Notes sit under each node.
- **LSM side:** a memtable row of `MEMTABLE_SIZE` slots labelled "in memory", then L0 and L1 rows of files. Each file shows its pages divided by a thin rule. Stale entries are struck through, and tombstones are shown as `†k`. A small key line under the side explains † and strike-through. Notes sit under each file.
- **Counter rows** under each side: written, read, space ×. On the final step a summary table replaces the counter rows, in the same reserved height. It has columns Metric / B-tree / LSM-tree, and the winner of each row is shown as text ("← lower" or a "wins" badge), not by colour alone.
- **Focus:** the side that isn't acting is dimmed (opacity, not hidden), and the acting side's header says "now".
- **Height:** reserve `view.reserve` levels and rows on every step.
- **Accessibility:** `role="img"` with an `aria-label` that summarises the op, the acting side, and both sides' counters (the pattern in `BloomStage`).

- [ ] **Step 1: Write `StorageStage`, its CSS and the `AlgorithmPage` branch, and add the README row.**
- [ ] **Step 2: Run `npm run typecheck && npm test && npm run build`.** Expected: PASS.
- [ ] **Step 3: Browser check in `npm run dev`, at 1440px, 900px and 320px, on every preset and on 40 random puts:** no horizontal scroll at 320px; the stage height is the same on the first, middle and last steps; the final summary is readable; the legend shows the five overridden labels; reduced motion causes no animation jumps.
- [ ] **Step 4: Commit** `feat(databases): draw the B-tree and LSM-tree side by side`
