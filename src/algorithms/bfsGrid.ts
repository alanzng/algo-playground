import type { Algorithm, GridCell, GridCellType, Step } from '../core/types';
import { InputError } from '../core/parse';

type Pos = [number, number];

interface Input {
  grid: GridCellType[][];
  start: Pos;
  end: Pos;
}

const DIRS: Pos[] = [
  [-1, 0], // up
  [0, 1], // right
  [1, 0], // down
  [0, -1], // left
];

const DEFAULT_GRID = ['S . . . # . . .', '. # # . # . # .', '. . # . . . # .', '# . # # # . # .', '. . . . # . . E'].join(
  '\n',
);

const fmt = ([r, c]: Pos) => `(${r},${c})`;

export const bfsGrid: Algorithm<Input> = {
  id: 'bfs-grid',
  name: 'Shortest Path in a Grid (BFS)',
  category: 'Graphs',
  difficulty: 'Medium',
  complexity: { time: 'O(rows·cols)', space: 'O(rows·cols)' },
  summary: 'Find the fewest moves from S to E, moving up/down/left/right around walls.',
  idea: [
    'BFS explores in rings: first every cell 1 step away, then every cell 2 steps away, and so on.',
    'A queue (first in, first out) keeps that order.',
    'So the first time BFS reaches E, it got there by a shortest route.',
    'Record each cell’s distance when it is first seen, so no cell is queued twice.',
  ],
  code: [
    'def shortest_path(grid, start, end):',
    '    queue = deque([start])',
    '    dist = {start: 0}',
    '    while queue:',
    '        cell = queue.popleft()',
    '        if cell == end:',
    '            return dist[cell]',
    '        for nxt in neighbors(cell):',
    '            if is_open(nxt) and nxt not in dist:',
    '                dist[nxt] = dist[cell] + 1',
    '                queue.append(nxt)',
    '    return -1',
  ],
  fields: [
    {
      key: 'grid',
      label: 'Grid',
      defaultValue: DEFAULT_GRID,
      multiline: true,
      hint: 'S = start, E = end, # = wall, . = open',
    },
  ],
  parse: (raw) => {
    const rows = raw.grid
      .trim()
      .split('\n')
      .map((line) => line.replace(/\s+/g, ''))
      .filter(Boolean);
    if (rows.length === 0) throw new InputError('The grid is empty.', 'grid');
    if (rows.length > 10 || rows.some((r) => r.length > 14)) throw new InputError('Keep the grid within 10 rows × 14 columns.', 'grid');
    if (rows.some((r) => r.length !== rows[0].length)) throw new InputError('Every row needs the same number of cells.', 'grid');
    let start: Pos | null = null;
    let end: Pos | null = null;
    const grid = rows.map((row, r) =>
      [...row].map((ch, c): GridCellType => {
        if (ch === 'S') {
          if (start) throw new InputError('Use exactly one S.', 'grid');
          start = [r, c];
          return 'start';
        }
        if (ch === 'E') {
          if (end) throw new InputError('Use exactly one E.', 'grid');
          end = [r, c];
          return 'end';
        }
        if (ch === '#') return 'wall';
        if (ch === '.') return 'open';
        throw new InputError(`Unknown cell "${ch}". Use S, E, # or .`, 'grid');
      }),
    );
    if (!start || !end) throw new InputError('The grid needs one S (start) and one E (end).', 'grid');
    return { grid, start, end };
  },
  run: ({ grid, start, end }) => {
    const rows = grid.length;
    const cols = grid[0].length;
    const steps: Step[] = [];
    const key = ([r, c]: Pos) => r * cols + c;

    const dist = new Map<number, number>();
    const parent = new Map<number, Pos>();
    const visited = new Set<number>(); // popped from the queue
    let queue: Pos[] = [];

    const push = (line: number, caption: string, extra: { current?: Pos; path?: Pos[]; vars?: Step['vars'] } = {}) => {
      const queued = new Set(queue.map(key));
      const pathSet = new Set((extra.path ?? []).map(key));
      const cells: GridCell[][] = grid.map((row, r) =>
        row.map((type, c) => {
          const k = r * cols + c;
          let state: GridCell['state'] = 'default';
          if (visited.has(k)) state = 'visited';
          if (queued.has(k)) state = 'queued';
          if (extra.current && key(extra.current) === k) state = 'current';
          if (pathSet.has(k)) state = 'path';
          return { type, state, value: dist.get(k) };
        }),
      );
      const shown = queue.slice(0, 6).map(fmt).join(' ');
      steps.push({
        view: { kind: 'grid', cells },
        line,
        caption,
        vars: {
          queue: queue.length > 6 ? `${shown} … (+${queue.length - 6})` : shown || '(empty)',
          ...(extra.current ? { cell: fmt(extra.current), 'dist[cell]': dist.get(key(extra.current)) ?? '?' } : {}),
          ...extra.vars,
        },
      });
    };

    queue = [start];
    push(2, `Put the start ${fmt(start)} in the queue.`);
    dist.set(key(start), 0);
    push(3, 'The start is 0 steps from itself.');

    while (queue.length > 0) {
      const cell = queue.shift()!;
      visited.add(key(cell));
      const d = dist.get(key(cell))!;
      push(5, `Take the oldest cell from the queue: ${fmt(cell)}, which is ${d} step(s) from the start.`, { current: cell });

      if (key(cell) === key(end)) {
        const path: Pos[] = [];
        let p: Pos | undefined = cell;
        while (p) {
          path.unshift(p);
          p = parent.get(key(p));
        }
        push(6, 'This is the end cell.', { current: cell });
        push(7, `Reached E in ${d} moves. Highlighted: one shortest path, traced back through each cell's parent.`, {
          path,
          vars: { answer: d },
        });
        return steps;
      }

      for (const [dr, dc] of DIRS) {
        const nxt: Pos = [cell[0] + dr, cell[1] + dc];
        const [r, c] = nxt;
        if (r < 0 || c < 0 || r >= rows || c >= cols) continue; // off the grid: neighbors() never yields it
        if (grid[r][c] === 'wall') continue; // walls are skipped quietly to keep the walkthrough short
        if (dist.has(key(nxt))) {
          push(9, `${fmt(nxt)} already has a distance, so skip it. BFS saw it first by a route at least as short.`, {
            current: cell,
            vars: { nxt: fmt(nxt) },
          });
          continue;
        }
        dist.set(key(nxt), d + 1);
        parent.set(key(nxt), cell);
        push(10, `New cell ${fmt(nxt)}: its distance is ${d} + 1 = ${d + 1}.`, { current: cell, vars: { nxt: fmt(nxt) } });
        queue.push(nxt);
        push(11, `Add ${fmt(nxt)} to the back of the queue.`, { current: cell, vars: { nxt: fmt(nxt) } });
      }
    }
    push(12, 'The queue is empty and E was never reached: there is no path. Return -1.');
    return steps;
  },
};
