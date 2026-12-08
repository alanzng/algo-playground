import type { CellState, GridCellState, Step } from '../core/types';

type Key = Exclude<CellState, 'default'> | Exclude<GridCellState, 'default'> | 'wall' | 'land' | 'water';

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
  land: 'Land, not visited yet',
  water: 'Water',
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
    const view = s.view;
    if (view.kind === 'grid') {
      for (const row of view.cells)
        for (const c of row) {
          if (c.state !== 'default') seen.add(c.state);
          if (c.type === 'wall' || c.type === 'land' || c.type === 'water') seen.add(c.type);
        }
    } else {
      if (view.kind === 'slots' && view.occupied.length > 0) seen.add('sorted');
      for (const st of Object.values(view.states)) if (st && st !== 'default') seen.add(st);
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
