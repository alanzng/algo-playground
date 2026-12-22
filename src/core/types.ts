/**
 * Core model: an algorithm is run once on an input and records a list of
 * Steps. The player then just moves an index back and forth over that list,
 * so stepping backwards is free and every frame is reproducible.
 */

/** Visual state of one array element. */
export type CellState =
  | 'default'
  | 'active' // the element the algorithm is "holding" / focused on
  | 'compare' // being compared right now
  | 'swap' // just moved
  | 'window' // inside the current window / range of interest
  | 'sorted' // final position confirmed
  | 'found' // the answer
  | 'dim'; // excluded from the search space

export interface Pointer {
  label: string;
  index: number;
}

export interface ArrayView {
  kind: 'array';
  /** cells = labelled boxes (searching), bars = height-by-value (sorting) */
  display: 'cells' | 'bars';
  values: number[];
  /**
   * Stable identity per element, so moved elements animate to their new slot
   * instead of just changing value. Defaults to the index.
   */
  ids?: number[];
  states: Partial<Record<number, CellState>>;
  pointers: Pointer[];
}

export type GridCellType = 'open' | 'wall' | 'start' | 'end' | 'land' | 'water';
export type GridCellState = 'default' | 'queued' | 'visited' | 'current' | 'path';

export interface GridCell {
  type: GridCellType;
  state: GridCellState;
  /** Number shown in the cell: distance for BFS, island number for DFS. */
  value?: number;
}

export interface GridView {
  kind: 'grid';
  cells: GridCell[][];
}

/** A DP table. `cells[r][c]` is null until filled in. */
export interface TableView {
  kind: 'table';
  rowHeaders: string[];
  colHeaders: string[];
  cells: (number | string | null)[][];
  /** keyed by `${row},${col}` */
  states: Partial<Record<string, CellState>>;
}

/**
 * A space of `size` possible values (days, buckets, PINs, IDs) filling up with
 * random draws, beside the chance that two draws share a value.
 */
export interface SlotsView {
  kind: 'slots';
  size: number;
  /** 'calendar' only for 365 slots (12 month rows); otherwise a near-square grid. */
  layout: 'calendar' | 'grid';
  /** Slots already taken, not counting the current draw. */
  occupied: number[];
  /** The current draw is 'active'; on a match the shared slot is 'found'. */
  states: Partial<Record<number, CellState>>;
  /** P(at least one match) by number of people; the same array for every step of a run. */
  curve: { n: number; p: number }[];
  /** People drawn so far, including the current one. */
  marker: number;
  /** People already compared with everyone before them: the curve point to show. */
  checked: number;
  /** Fewest people for a 50% chance of a match. */
  halfPoint: number;
}

/**
 * Doors for the Monty Hall game, beside the win rates of staying and switching
 * over the games played so far.
 */
export interface DoorsView {
  kind: 'doors';
  doors: number;
  /** pick 'active', the door left closed to switch to 'compare', opened 'dim', the car once revealed 'found' */
  states: Partial<Record<number, CellState>>;
  pick?: number;
  /** The car's door. We peek at it from the start; the player in the story can't. */
  car?: number;
  /** The one other door the host leaves closed: switching means taking it. */
  keep?: number;
  opened: number[];
  /** True once this game's doors are all shown. */
  revealed: boolean;
  /** Win rates after each counted game; the same array for every step of a run. */
  series: { game: number; stay: number; switch: number }[];
  /** Counted games so far: how much of the series to draw. */
  played: number;
  /** Long-run rates the lines settle towards. */
  theory: { stay: number; switch: number };
}

/**
 * A Bloom filter's bit array, the word being added or checked, and the running
 * tally of check results beside the theoretical false-positive curve.
 */
export interface BloomView {
  kind: 'bloom';
  m: number;
  k: number;
  /** 1 or 0 per bit, after this step. */
  bits: number[];
  /**
   * Bits this step touches: being set 'active', checked and 1 'compare', the
   * 0 that answers "no" 'dim', every bit of a false positive 'window'.
   */
  states: Partial<Record<number, CellState>>;
  /** Which hashes point at each touched bit, e.g. { 5: ['h1'], 17: ['h2', 'h3'] }. */
  labels: Partial<Record<number, string[]>>;
  phase: 'start' | 'add' | 'check' | 'done';
  word?: string;
  /** The touched indexes in hash order (h1 first). */
  indexes: number[];
  verdict?: 'no' | 'maybe' | 'false-positive';
  /** Distinct words added so far. */
  added: string[];
  /** Every distinct word the run will add, so the list keeps its size as words go in. */
  allWords: string[];
  tally: { no: number; maybe: number; falsePositive: number };
  /** Theoretical false-positive rate for n = 0..N distinct words; the same array every step. */
  curve: { n: number; p: number }[];
  /** Distinct words added so far: where the marker sits on the curve. */
  marker: number;
}

export interface SummaryRow {
  metric: string;
  btree: string;
  lsm: string;
  winner: 'btree' | 'lsm' | 'tie';
}

/**
 * A B+ tree and a leveled LSM-tree after the same operations, with the page
 * I/O each has paid so far.
 */
export interface StorageView {
  kind: 'storage';
  focus: 'btree' | 'lsm' | 'both';
  /** The operation being run, e.g. "put 7". */
  op?: string;
  /** B-tree levels, root first. */
  btree: { id: number; keys: number[] }[][];
  memtable: LsmEntry[];
  l0: LsmFile[];
  l1: LsmFile[];
  /** Keys: 'b<nodeId>', 'mem', '<fileId>', '<fileId>:<page>'. */
  states: Partial<Record<string, CellState>>;
  /** Same keys; short text under a node or file, e.g. "split", "bloom: no". */
  notes: Partial<Record<string, string>>;
  counters: { btree: Costs; lsm: Costs };
  /** Final step only. */
  summary?: SummaryRow[];
  /**
   * Largest sizes in this run, so the stage keeps one height. `btreeWidths[d]`
   * is the most nodes the level `d` steps above the leaves ever holds (leaves first).
   */
  reserve: { btreeLevels: number; btreeWidths: number[]; l0Files: number; l1Files: number };
}


/**
 * An LRU cache: a hash map from key to node, and a doubly linked list of those
 * nodes from most to least recently used, between dummy head and tail nodes.
 */
export interface LruView {
  kind: 'lru';
  capacity: number;
  /** Every call in order, the constructor first; `out` is what it returned, once it has. */
  tape: { label: string; out?: string }[];
  /** Index into `tape` of the call running now; `tape.length` once all are done. */
  current: number;
  /** Keys in the map, in Python dict order. */
  map: number[];
  /** A key just looked up that is not in the map. */
  probe?: number;
  /** Linked nodes from head to tail: most recently used first. */
  list: { key: number; value: number }[];
  /**
   * A node outside the list: just unlinked, just made, or evicted. It floats
   * above list slot `at` (head is slot 0, the first node slot 1).
   */
  loose?: { key: number; value: number; at: number };
  /** Keys: 'n<key>' for a node, 'm<key>' for a map entry, 'head', 'tail'. */
  states: Partial<Record<string, CellState>>;
  /** Same keys as `states`: a word or two beside a node, e.g. "new", "evicted". */
  notes: Partial<Record<string, string>>;
}

/**
 * An LFU cache: a map from key to [value, freq], and one bucket per use count
 * holding the keys used exactly that many times, oldest first.
 */
export interface LfuView {
  kind: 'lfu';
  capacity: number;
  /** Every call in order, the constructor first; `out` is what it returned, once it has. */
  tape: { label: string; out?: string }[];
  /** Index into `tape` of the call running now; `tape.length` once all are done. */
  current: number;
  /** key → [value, freq], in Python dict order. */
  nodes: { key: number; value: number; freq: number }[];
  /** A key just looked up that is not in the cache. */
  probe?: number;
  /** Buckets in use, lowest count first; each bucket's keys oldest first. */
  buckets: { freq: number; keys: number[] }[];
  minFreq: number;
  /**
   * A key in no bucket: taken out to move up one, just made, or evicted. It
   * floats above where the bucket for `freq` sits (or would sit).
   */
  loose?: { key: number; value: number; freq: number };
  /** Keys: 'n<key>' for a key in a bucket or in hand, 'm<key>' for a map entry. */
  states: Partial<Record<string, CellState>>;
  /** Same keys as `states`: a word or two on a key, e.g. "next out", "evicted". */
  notes: Partial<Record<string, string>>;
}

/**
 * Find Median from Data Stream: lo, a max-heap of the smaller half, and hi, a
 * min-heap of the larger half, each in heapq list order.
 */
export interface MedianView {
  kind: 'median';
  /** Every call in order, the constructor first; `out` is what it returned, once it has. */
  tape: { label: string; out?: string }[];
  /** Index into `tape` of the call running now; `tape.length` once all are done. */
  current: number;
  /** Real values (lo's are not negated); `id` follows a number as it moves, so it slides. */
  lo: { id: number; value: number }[];
  hi: { id: number; value: number }[];
  /** A number just popped from one heap and not yet pushed into the other. */
  loose?: { id: number; value: number };
  /** What findMedian is returning: '?' while it checks, then the value. */
  median?: string;
  /** Keys: 'n<id>'. */
  states: Partial<Record<string, CellState>>;
  /** Same keys: the variable a number in hand is held in, "x" or "y". */
  notes: Partial<Record<string, string>>;
  /** Most tree rows either heap needs in this run (at least 2), so the stage keeps one height. */
  rows: number;
  /** Numbers added in the whole run, so the sorted row keeps one width. */
  most: number;
}

/**
 * Sliding Window Median: the array with its window, the two heaps (dead
 * numbers still inside them), the dead counts, and the medians so far.
 */
export interface WindowMedianView {
  kind: 'window-median';
  nums: number[];
  k: number;
  /** Pointers under the array, e.g. out and x while the window slides. */
  pointers: Pointer[];
  /** Heaps in heapq list order, real values; `id` is the number's index in nums. */
  lo: { id: number; value: number }[];
  hi: { id: number; value: number }[];
  /** A number popped and not yet pushed: moving across, or just deleted. */
  loose?: { id: number; value: number };
  /** Ids of numbers marked dead and still in a heap. */
  dead: number[];
  /** dead's nonzero counts, in Python dict order. */
  pending: { value: number; count: number }[];
  /** Medians so far, as Python prints them. */
  result: string[];
  /** Keys: 'a<i>' an array cell, 'n<id>' a heap number, 'r<j>' a result. */
  states: Partial<Record<string, CellState>>;
  /** Same keys as `states`. */
  notes: Partial<Record<string, string>>;
  /** Most tree rows either heap needs in this run (at least 2), so the stage keeps one height. */
  rows: number;
  /** Most tree rows each heap needs in this run, for when the trees stack. */
  stackRows: { lo: number; hi: number };
}

/**
 * IPO: every project's capital and profit, the capital line, locked (a
 * min-heap by capital) and ready (a max-heap by profit), and the projects
 * finished so far. Projects are named by their index: P0, P1, ...
 */
export interface IpoView {
  kind: 'ipo';
  k: number;
  capital: number[];
  profits: number[];
  w: number;
  /** The capital line's right end: the most capital needed or reached in the run. */
  scale: number;
  /** The round running now, from 1; 0 before the first. */
  round: number;
  /** Project ids in heapq list order. */
  locked: number[];
  ready: number[];
  /** A project popped from locked and not yet pushed into ready. */
  loose?: number;
  /** Finished projects, in order. */
  done: number[];
  /** Profit just added to w. */
  gain?: number;
  /** Keys: 'n<id>' for a project, in the table, the heaps and the finished row. */
  states: Partial<Record<string, CellState>>;
  notes: Partial<Record<string, string>>;
  /** Most tree rows either heap needs in this run (at least 2), so the stage keeps one height. */
  rows: number;
  /** Most tree rows each heap needs in this run, for when the trees stack. */
  stackRows: { locked: number; ready: number };
}

export type View =
  | IpoView
  | ArrayView
  | GridView
  | TableView
  | SlotsView
  | DoorsView
  | BloomView
  | StorageView
  | LruView
  | LfuView
  | MedianView
  | WindowMedianView;

export interface Step {
  view: View;
  /** 1-based line of `Algorithm.code` being executed */
  line: number;
  /** One plain-language sentence explaining what just happened and why. */
  caption: string;
  /** Variables worth watching at this moment. */
  vars: Record<string, string | number | boolean>;
  /** Index into `Algorithm.codeTabs` that `line` refers to. Defaults to 0. */
  tab?: number;
}

export interface InputField {
  key: string;
  label: string;
  defaultValue: string;
  hint?: string;
  multiline?: boolean;
  /** Phone keyboard to show. Defaults to 'numeric', or 'text' for lists. Use 'text' when a minus sign is valid. */
  inputMode?: 'text' | 'numeric';
}

/** One-click input, e.g. a real-world example. `values` are raw field texts. */
export interface Preset {
  label: string;
  values: Record<string, string>;
}

export interface Algorithm<I = unknown> {
  id: string;
  name: string;
  category: 'Searching' | 'Sorting' | 'Arrays' | 'Graphs' | 'Dynamic Programming' | 'Probability' | 'Databases' | 'Design';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  complexity: { time: string; space: string };
  /** One line: what problem it solves. */
  summary: string;
  /** Short bullets: the intuition, read before pressing play. */
  idea: string[];
  /** Python source shown in the code panel, one entry per line. */
  code: string[];
  /** Optional code tabs; when present a step's `tab` picks which one `line` is in. */
  codeTabs?: { label: string; code: string[] }[];
  fields: InputField[];
  /** Optional one-click inputs, shown as buttons above the stage. */
  presets?: Preset[];
  /** Override colour-key labels where the default wording would mislead for this algorithm. */
  legend?: Partial<Record<CellState | GridCellState | GridCellType, string>>;
  /** Turn raw field text into typed input. Throw an InputError (naming the field) with a friendly message on bad input. */
  parse: (raw: Record<string, string>) => I;
  run: (input: I) => Step[];
}

/** One LSM entry; `stale` marks a copy that a newer version of the same key shadows. */
export interface LsmEntry {
  key: number;
  tombstone: boolean;
  stale?: boolean;
}

/** An immutable sorted LSM file on disk. */
export interface LsmFile {
  id: string;
  entries: LsmEntry[];
}

/** Page-level I/O counters shared by the B-tree and LSM-tree models. */
export interface Costs {
  writes: number;
  gets: number;
  scans: number;
  pagesWritten: number;
  pagesRead: number;
  getReads: number;
  scanReads: number;
  slotsOnDisk: number;
  liveKeys: number;
  /** Live keys that have at least one entry in a disk file (the memtable does not count). */
  liveOnDisk: number;
}
