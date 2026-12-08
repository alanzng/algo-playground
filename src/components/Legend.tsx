import type { CellState, GridCellState, Step } from '../core/types';

type Key = Exclude<CellState, 'default'> | Exclude<GridCellState, 'default'> | 'wall';

const LABELS: Record<Key, string> = {
  compare: 'Comparing',
  active: 'Holding',
  swap: 'Just moved',
  window: 'In window',
  sorted: 'Final spot',
  found: 'Answer',
  dim: 'Ruled out',
  current: 'Current cell',
  queued: 'In queue',
  visited: 'Done (number = distance)',
  path: 'Shortest path',
  wall: 'Wall',
};

/** Marks shown on top of the colour, so no state relies on colour alone. */
export const STATE_MARK: Partial<Record<Key, string>> = {
  swap: '⇄',
  found: '✓',
};

const ORDER = Object.keys(LABELS) as Key[];

/** The states that actually appear in this run, in a fixed order. */
export function usedStates(steps: Step[]): Key[] {
  const seen = new Set<Key>();
  for (const s of steps) {
    if (s.view.kind === 'array') {
      for (const st of Object.values(s.view.states)) if (st && st !== 'default') seen.add(st);
    } else {
      for (const row of s.view.cells)
        for (const c of row) {
          if (c.state !== 'default') seen.add(c.state);
          if (c.type === 'wall') seen.add('wall');
        }
    }
  }
  return ORDER.filter((k) => seen.has(k));
}

export function Legend({ keys, overrides }: { keys: Key[]; overrides?: Partial<Record<string, string>> }) {
  return (
    <ul className="legend" aria-label="Colour key">
      {keys.map((key) => (
        <li key={key}>
          <span className={`swatch swatch--${key}`} aria-hidden="true">
            {STATE_MARK[key]}
          </span>
          {overrides?.[key] ?? LABELS[key]}
        </li>
      ))}
    </ul>
  );
}
