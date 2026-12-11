# B-tree vs LSM-tree: design

Date: 2026-12-11
Status: approved 2026-12-11

## Intent

Add a **B-tree vs LSM-tree** page to Algo Playground, in a new **Databases** category. It is for **system-design interview prep**, so the page puts the *trade-offs* first and shows only as much of each structure's mechanics as is needed to explain where each cost comes from.

Someone who finishes it should be able to say in an interview:

1. **Writes:** an LSM-tree turns random writes into sequential appends. It buffers writes in memory, flushes them as sorted files, and pays later in compaction. A B-tree rewrites a whole page in place on every write, and more on a split.
2. **Reads:** a B-tree get costs a steady 1 page, because its inner pages stay in memory and only the leaf is read. An LSM get costs anywhere from 0 to several pages: a memtable hit is free, Bloom filters make most misses free, but every wrong "maybe" from a Bloom filter wastes a page read. Bloom filters can't help range scans at all, and a scan must merge every source.
3. **Space:** an LSM-tree keeps stale versions and tombstones until compaction cleans them up. A B-tree leaves half-empty pages after splits.
4. **When to pick which:** write-heavy workloads such as logging, time series and ingestion favour LSM (RocksDB, Cassandra). Read-heavy and range-scan-heavy workloads favour B-tree (Postgres, MySQL InnoDB).

## Goals

- **Side by side:** the same list of operations runs through a B-tree and an LSM-tree, and the two are drawn next to each other on one stage.
- **Live counters under each side:** pages written, pages read and space used. Every number comes from the simulation, none from a formula.
- The final step turns the counters into the ratios people quote in interviews: write amplification, read cost per get, pages per scan and space amplification. It then states which side won each one and why.
- Presets that match interview scenarios: **Write-heavy**, **Read-heavy**, **Updates**, **Range scans**.
- The page fits the app's step-through model: Python code panel, highlighted line, one plain caption per step, variables, play/step/scrub, editable input and preset chips.

## Non-goals

- No tiered compaction and no toggle. Leveled only. "The idea" explains tiered in one sentence (writes less, reads and stores more). *(User decision.)*
- No write-ahead log, no caching or buffer pool, no concurrency or locking, no crash recovery. "The idea" mentions WAL in one line (both use one, so it cancels out).
- No byte-level realism. The unit is a page that holds 3 entries.
- No separate B-tree or LSM pages. The Bloom Filter page already exists and is linked from the idea text.
- No chart of costs against workload mix (approach C, rejected).

## Anti-goals (would be a failure even if it works)

- A preset whose story is false under the simulation, for example "Write-heavy", where LSM ends up writing *more*. Tests pin each preset's winner. If a story doesn't hold, change the preset's workload, never the counting rules.
- Counters that compare unlike units, for example B-tree pages against LSM entries.
- Mechanics so detailed that the trade-off gets lost. Every step's caption should touch on cost when the step costs something ("…this split writes 3 pages").
- Colour-only meaning. Node and file states also carry text or a mark.
- The stage jumps in height while stepping.

## Constraints

- `Algorithm.run(input)` returns `Step[]` once, and the output is deterministic (`src/core/types.ts`).
- `View` is a union switched on in `src/components/AlgorithmPage.tsx`. A new kind needs a new stage component and a branch there. `Legend.usedStates` reads `view.states` for every non-grid view.
- `Algorithm.category` is a string union, and `categories` in `src/algorithms/index.ts` sets the sidebar order. Add `'Databases'` to both, last.
- `CodePanel` takes a single `code: string[]`. Tabs need a small extension (see Code panel).
- No new runtime dependencies. Drawing is HTML/CSS or inline SVG.
- Mobile-first: no horizontal scroll at 320px. On narrow stages (container query, as in the Bloom and Doors stages) the two sides stack, B-tree above LSM.

## Approaches considered

- **A. One page, both structures side by side, same workload, live counters (chosen).** It *shows* the trade-off as you step. It's the most work: one new two-panel view, plus tabs in the code panel.
- **B. Two separate step-through pages plus a written pros/cons panel.** It fits the app as it is, but the comparison happens in the reader's head, and the comparison is the whole point.
- **C. Two step-through pages plus a calculator page with a cost chart.** It breaks the step-through pattern, and the numbers come from formulas instead of something the reader watched happen.

The user picked A.

## Design

### Cost model (shared by both sides)

- **Page** = up to **3 entries**. A B-tree node is one page. An LSM file of n entries takes ⌈n/3⌉ pages.
- **Pages written:** every page that is written or rewritten to disk.
- **Pages read:** every page read from disk. In memory, and so free: the memtable, B-tree inner (non-leaf) pages, LSM Bloom filters and per-file key ranges. *(User decision, option A after the builder check: both sides keep their index in memory, as real databases do, so read costs compare leaf/data pages only.)* Inner pages are still **written** to disk when they change, so splits still count as writes.
- **Write amplification** = (pages written × 3) ÷ number of puts and deletes. In other words, entry-slots written to disk per entry the user wrote.
- **Read cost per get** = pages read by gets ÷ number of gets.
- **Pages per scan** = pages read by scans ÷ number of scans.
- **Space amplification** = entry slots on disk ÷ live keys. For the B-tree that's every page × 3, inner pages included, since they take disk space (*my call*). For the LSM it's every entry in every file, stale versions and tombstones included (the memtable doesn't count). The B-tree shows half-empty pages and the LSM shows duplicates.

Counters are shown live under each side. The ratios appear on the final step, and are also kept in the variables panel as they go.

### B-tree side

- **A B+ tree:** keys live in the leaves, the leaves are linked for scans, and inner nodes hold separator keys. Max 3 keys per node, and a full node splits 2 + 2 when a 4th key arrives (*my call*). The page calls it "B-tree", because that's what interviewers say, and "The idea" adds one line saying it is a B+ tree, as in real databases.
- **put k:** walk the path (inner pages are in memory) and read the leaf (1 page read), insert or overwrite in the leaf, and write the leaf (1 page). A split writes both halves plus the parent, and the cascade goes up as far as needed. Overwriting an existing key rewrites the leaf in place (1 page).
- **delete k:** read the leaf, remove the key and write the leaf. No merging of under-full nodes (*my call*: an under-full page counts as space waste, which is a fair point to make).
- **get k:** walk the cached inner pages and read the leaf: always 1 page read. The step still highlights the whole path.
- **scan a–b:** read the first leaf, then follow leaf links until past b. Pages read = leaves touched.

### LSM-tree side (leveled)

- **Memtable:** holds up to **4** entries (*my call*). It is sorted, and a delete puts a tombstone in it.
- **Flush:** when the memtable is full, write it as one new sorted file in L0 (⌈4/3⌉ = 2 pages written). Each file has a Bloom filter and a key range (min–max).
- **L0:** files may overlap. When L0 reaches **2 files**, compact.
- **Compaction (L0 → L1):** merge all L0 files with the L1 files whose key ranges overlap theirs. The newest version of each key wins, and tombstones are dropped because L1 is the bottom level. Write the result as new L1 files of up to 3 entries each (*my call: L1 files are page-sized, so "only overlapping files are rewritten" is visible*). Pages read = the input files' pages. Pages written = the output pages. L1 files untouched by the merge stay as they are. This is how ascending keys (time series) make compaction cheap.
- **Bloom filters are real and small** (*user decision, option A*). Each file gets a Bloom filter built with the existing hashing in `src/algorithms/bloomMath.ts` (`indexesFor`, the key as a decimal string), sized small enough that false positives happen at this scale. The bits per key and k are the builder's call, tuned so the Read-heavy preset shows at least one false positive. Output stays deterministic.
- **get k:** check the memtable (free), then L0 newest first, then the one L1 file whose range covers k. For each file, check the range and then the Bloom filter (both free). If the Bloom filter says "maybe", read 1 page (assume a per-file page index). If the key isn't there, that read was a **false positive**: the caption says so, and the search goes on. Stop at the first hit; a tombstone means "not found". The step notes each file as "range", "bloom: no", "bloom: maybe → wasted read" or "hit". "The idea" links to the Bloom Filter page.
- **scan a–b:** Bloom filters can't help here. Read the pages that overlap a–b in each L0 file and in each overlapping L1 file, take the memtable from memory, then merge. The step shows how many **sources were merged** (memtable + L0 files + L1), and the caption points out that this is the LSM's weak spot.
- **Tuning** (*my call, after the builder check*): the memtable size (4) and the L0 trigger (2 files) may be retuned once for the whole page so the presets tell their stories. They are not per-preset settings.

### Input

One field, **Operations**, multiline: `put 7, put 3, get 3, delete 7, scan 2-8`. Commas or newlines separate operations. Keys are integers 0–99. At most 40 operations. Bad tokens raise an `InputError` with the offending text ("`pt 7` isn't an operation. Use put, get, delete or scan."). Values are not modelled: `put k` stores key k.

### Steps

Each operation runs on the **B-tree first, then the LSM-tree**. The side that is acting is highlighted and the other is dimmed, so a caption only ever talks about one side. Per side:

- **put/delete:** one step for the write. Each split (B-tree) gets its own step, and so do a flush and a compaction (LSM).
- **get:** one step on each side. The B-tree step highlights the path. The LSM step marks each place it checked: memtable, files skipped by range or Bloom filter, files read, and the hit.
- **scan:** one step on each side. Pages read are highlighted.
- **Start step:** both structures are empty, and the caption says what's about to be compared.
- **Final step:** a comparison table of the four ratios for B-tree and LSM, the winner of each marked in text, and a caption of 1–2 sentences that ties the result to the workload, e.g. "Mostly ascending writes: LSM wrote 2.1 slots per put to the B-tree's 4.3, but its gets cost 0 to 3 pages where the B-tree's always cost 1."

Expect roughly 2–4 steps per operation. The builder keeps captions short and cost-focused.

### View

A new `StorageView` (name is the builder's call):

```ts
interface StorageView {
  kind: 'storage';
  /** Which side this step is about, or both on start/final steps. */
  focus: 'btree' | 'lsm' | 'both';
  op?: string;                       // e.g. "put 7"
  btree: {
    /** Levels from root down; each node = its keys. Node ids are stable for animation. */
    levels: { id: number; keys: number[] }[][];
    states: Partial<Record<number, CellState>>; // by node id: on path, written, split…
  };
  lsm: {
    memtable: { key: number; tombstone: boolean }[];
    l0: LsmFile[];                    // newest first
    l1: LsmFile[];                    // sorted by range
    states: Partial<Record<string, CellState>>; // by file id / 'mem': checked, skipped, read, written
    /** Why each touched file was skipped or read, shown as text: "range", "bloom", "read", "hit". */
    notes: Partial<Record<string, string>>;
  };
  counters: { btree: Costs; lsm: Costs };
  /** Final step only. */
  summary?: { metric: string; btree: string; lsm: string; winner: 'btree' | 'lsm' | 'tie' }[];
}
interface LsmFile { id: string; entries: { key: number; tombstone: boolean }[] }
interface Costs { pagesWritten: number; pagesRead: number; slotsOnDisk: number; liveKeys: number }
```

The legend needs `states` on the view for `usedStates`. The builder either exposes a merged `states` map or teaches `usedStates` about this view.

### Stage layout

```
 op: put 9                                   (acting side highlighted)
┌──────── B-tree ────────┐  ┌──────── LSM-tree (leveled) ─────────┐
│        [ 7 ]           │  │ memtable  3 9 · ·        (in memory) │
│     /       \          │  │ L0  [1 4 7]  [2 5 8]   bloom ✓ range │
│ [3 5] ──→ [7 9 12]     │  │ L1  [1 2 3][4 5 6][7 8 9]            │
│                        │  │                                     │
│ written 12  read 9     │  │ written 19  read 6                  │
│ space 1.4×             │  │ space 1.8×  (3 stale)               │
└────────────────────────┘  └─────────────────────────────────────┘
```

- Fixed stage height for a run: reserve the tallest B-tree and the most L0/L1 rows that occur in any step of this run (precompute across steps, as `pointerRows` does).
- On the final step, the comparison table replaces or overlays the counter rows. Which one is the builder's call, but the stage height must not change.
- Stale entries in LSM files (a key that also exists in a newer place) and tombstones are marked visibly, with strike-through or a † mark plus a legend entry.

### Code panel

Two tabs, **B-tree** and **LSM-tree**, each with short Python covering put/get/scan (delete as a put of a tombstone on the LSM side). Extension:

- `Algorithm.codeTabs?: { label: string; code: string[] }[]` and `Step.tab?: number`. When `codeTabs` is set, `CodePanel` shows tabs, follows the step's tab automatically, and lets the user click the other tab to read it (the highlight only shows on the active tab). `algo.code` and `step.line` keep working for every other page.
- The `now-line` under the stage (narrow layout) uses the step's tab.

### Presets

| Chip | Workload | Story the tests pin |
|---|---|---|
| Write-heavy | ~30 puts, mostly ascending keys (log / time series), 2 gets | LSM write amplification < B-tree's |
| Read-heavy | ~10 puts, flushed to disk, then ~20 gets of mostly existing keys and a few missing ones | B-tree read cost per get ≤ LSM's, and at least one Bloom false positive happens |
| Updates | ~10 keys, each overwritten several times | LSM space amplification > B-tree's at some point before compaction; captions point out stale versions |
| Range scans | ~15 puts, a few scans | B-tree pages per scan < LSM's. If no reasonable workload makes that hold, pin instead: the LSM merges ≥ 2 sources per scan, the B-tree walks 1 chain of leaves, and the caption says so honestly (*my call*). |

The default input is the Write-heavy preset (*my call*: it is the headline LSM win). The exact workloads are the builder's call, as long as the pinned stories hold.

### The idea (bullets, draft)

- Both store sorted keys on disk in pages. They differ in *when* they pay: a B-tree pays on every write, an LSM-tree pays later, in compaction, and on reads.
- Watch the counters: write amplification, pages read per get, pages per scan, space amplification.
- Both sides keep their index in memory (B-tree inner pages; LSM Bloom filters and key ranges), so pages read means data pages only.
- Leveled compaction (shown here) keeps reads and space low. Tiered compaction merges less often: fewer writes, but more files to read and more space.
- Real systems: LSM in RocksDB, Cassandra, LevelDB; B-tree (strictly a B+ tree) in Postgres, MySQL InnoDB, SQLite.
- Both use a write-ahead log for crash safety, so it is left out here.

### Other touches

- Header chips: complexity strings such as Time "B-tree O(log n) · LSM O(1) amortised write". The builder may adapt the chip text.
- Register in `src/algorithms/index.ts`, add `'Databases'` to `categories` and the type, and add a README row.
- Tests: B-tree invariants after random workloads (sorted, ≤3 keys, balanced), LSM get matches a reference map after random workloads, counter arithmetic on a hand-checked tiny workload, each preset's pinned story, and parser errors.

## Left to the builder

- Exact Python text for the two tabs and its line mapping.
- Exact `CellState` mapping for nodes and files, and legend override wording.
- Preset workloads, within the pinned stories.
- Caption wording, within the intent.
- Whether the summary replaces or overlays the counters on the final step.
- View type names.
