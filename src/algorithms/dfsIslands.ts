import type { Algorithm, GridCell, GridCellType, Step } from '../core/types';
import { InputError } from '../core/parse';

type Pos = [number, number];

const DEFAULT_GRID = ['1 1 0 0 0 1', '1 1 0 1 0 1', '0 0 0 1 1 0', '1 0 0 0 1 0', '1 1 0 0 0 0'].join('\n');

// Same order as the code: down, up, right, left.
const DIRS: { d: Pos; name: string; line: number }[] = [
  { d: [1, 0], name: 'down', line: 14 },
  { d: [-1, 0], name: 'up', line: 15 },
  { d: [0, 1], name: 'right', line: 16 },
  { d: [0, -1], name: 'left', line: 17 },
];

const fmt = ([r, c]: Pos) => `(${r},${c})`;

export const dfsIslands: Algorithm<GridCellType[][]> = {
  id: 'dfs-islands',
  name: 'Number of Islands (DFS)',
  category: 'Graphs',
  difficulty: 'Medium',
  complexity: { time: 'O(rows·cols)', space: 'O(rows·cols)' },
  summary: 'Count groups of land cells (1) that touch up/down/left/right.',
  idea: [
    'Scan the grid cell by cell. Each time you find land nobody has visited, you have found a new island.',
    'From that cell, DFS goes as deep as it can: it visits a neighbour, then that neighbour’s neighbour, and so on, before backing up.',
    'Mark each land cell when you visit it, so it is never counted twice.',
    'When the DFS returns, the whole island is marked, and the scan continues.',
  ],
  code: [
    'def num_islands(grid):',
    '    count = 0',
    '    for r in range(rows):',
    '        for c in range(cols):',
    "            if grid[r][c] == '1':",
    '                count += 1',
    '                dfs(grid, r, c)',
    '    return count',
    '',
    'def dfs(grid, r, c):',
    "    if not in_grid(r, c) or grid[r][c] != '1':",
    '        return',
    "    grid[r][c] = '#'  # visited",
    '    dfs(grid, r + 1, c)',
    '    dfs(grid, r - 1, c)',
    '    dfs(grid, r, c + 1)',
    '    dfs(grid, r, c - 1)',
  ],
  fields: [
    { key: 'grid', label: 'Grid', defaultValue: DEFAULT_GRID, multiline: true, hint: '1 = land, 0 = water' },
  ],
  legend: {
    current: 'Current cell',
    queued: 'On the call stack',
    visited: 'Visited (number = island)',
  },
  parse: (raw) => {
    const rows = raw.grid
      .trim()
      .split('\n')
      .map((line) => line.replace(/\s+/g, ''))
      .filter(Boolean);
    if (rows.length === 0) throw new InputError('The grid is empty.', 'grid');
    if (rows.length > 8 || rows.some((r) => r.length > 10)) throw new InputError('Keep the grid within 8 rows × 10 columns.', 'grid');
    if (rows.some((r) => r.length !== rows[0].length)) throw new InputError('Every row needs the same number of cells.', 'grid');
    return rows.map((row) =>
      [...row].map((ch): GridCellType => {
        if (ch === '1') return 'land';
        if (ch === '0') return 'water';
        throw new InputError(`Unknown cell "${ch}". Use 1 for land and 0 for water.`, 'grid');
      }),
    );
  },
  run: (grid) => {
    const rows = grid.length;
    const cols = grid[0].length;
    const steps: Step[] = [];
    const island = new Map<number, number>(); // visited cell -> island number
    const stack: Pos[] = []; // cells whose dfs call is still running
    const key = ([r, c]: Pos) => r * cols + c;
    let count = 0;

    const push = (line: number, caption: string, current?: Pos, extra: Step['vars'] = {}) => {
      const onStack = new Set(stack.map(key));
      const cells: GridCell[][] = grid.map((row, r) =>
        row.map((type, c) => {
          const k = r * cols + c;
          let state: GridCell['state'] = 'default';
          if (island.has(k)) state = 'visited';
          if (onStack.has(k)) state = 'queued';
          if (current && key(current) === k) state = 'current';
          return { type, state, value: island.get(k) };
        }),
      );
      const shown = stack.map(fmt);
      steps.push({
        view: { kind: 'grid', cells },
        line,
        caption,
        vars: {
          count,
          ...(current ? { cell: fmt(current) } : {}),
          'call stack': shown.length > 5 ? `… ${shown.slice(-5).join(' → ')}` : shown.join(' → ') || '(empty)',
          ...extra,
        },
      });
    };

    const dfs = (pos: Pos, from: string) => {
      const [r, c] = pos;
      if (r < 0 || c < 0 || r >= rows || c >= cols) return; // off the grid: skipped quietly to keep the walkthrough short
      if (grid[r][c] === 'water') {
        push(11, `Going ${from}: ${fmt(pos)} is water, so this call returns straight away.`, pos);
        return;
      }
      if (island.has(key(pos))) {
        push(11, `Going ${from}: ${fmt(pos)} is already visited, so this call returns straight away.`, pos);
        return;
      }
      island.set(key(pos), count);
      stack.push(pos);
      push(13, `${fmt(pos)} is unvisited land. Mark it as part of island ${count}.`, pos);
      for (const { d, name, line } of DIRS) {
        push(line, `From ${fmt(pos)}, try ${name}.`, pos);
        dfs([r + d[0], c + d[1]], name);
      }
      stack.pop();
      push(
        17,
        stack.length
          ? `All 4 directions from ${fmt(pos)} are done. Back up to ${fmt(stack[stack.length - 1])}.`
          : `All 4 directions from ${fmt(pos)} are done, and the call stack is empty: island ${count} is fully marked.`,
        stack[stack.length - 1],
      );
    };

    push(2, 'No islands found yet: count = 0.');
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const pos: Pos = [r, c];
        if (grid[r][c] !== 'land') {
          push(5, `Scan ${fmt(pos)}: water.`, pos);
        } else if (island.has(key(pos))) {
          push(5, `Scan ${fmt(pos)}: land, but already part of island ${island.get(key(pos))}.`, pos);
        } else {
          push(5, `Scan ${fmt(pos)}: land that no DFS has reached. A new island!`, pos);
          count++;
          push(6, `count = ${count}.`, pos);
          push(7, `Start a DFS from ${fmt(pos)} to mark all of island ${count}.`, pos);
          dfs(pos, 'in');
        }
      }
    }
    push(8, `Scan finished. There ${count === 1 ? 'is 1 island' : `are ${count} islands`}.`, undefined, { answer: count });
    return steps;
  },
};
