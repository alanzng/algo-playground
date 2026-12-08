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

export type View = ArrayView | GridView | TableView;

export interface Step {
  view: View;
  /** 1-based line of `Algorithm.code` being executed */
  line: number;
  /** One plain-language sentence explaining what just happened and why. */
  caption: string;
  /** Variables worth watching at this moment. */
  vars: Record<string, string | number | boolean>;
}

export interface InputField {
  key: string;
  label: string;
  defaultValue: string;
  hint?: string;
  multiline?: boolean;
}

export interface Algorithm<I = unknown> {
  id: string;
  name: string;
  category: 'Searching' | 'Sorting' | 'Arrays' | 'Graphs' | 'Dynamic Programming';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  complexity: { time: string; space: string };
  /** One line: what problem it solves. */
  summary: string;
  /** Short bullets: the intuition, read before pressing play. */
  idea: string[];
  /** Python source shown in the code panel, one entry per line. */
  code: string[];
  fields: InputField[];
  /** Override colour-key labels where the default wording would mislead for this algorithm. */
  legend?: Partial<Record<CellState | GridCellState | GridCellType, string>>;
  /** Turn raw field text into typed input. Throw an InputError (naming the field) with a friendly message on bad input. */
  parse: (raw: Record<string, string>) => I;
  run: (input: I) => Step[];
}
