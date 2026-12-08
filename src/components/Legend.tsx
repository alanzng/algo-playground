const ARRAY_ITEMS = [
  ['compare', 'Comparing'],
  ['active', 'Holding'],
  ['swap', 'Just moved'],
  ['window', 'In window'],
  ['sorted', 'Final spot'],
  ['found', 'Answer'],
  ['dim', 'Ruled out'],
] as const;

const GRID_ITEMS = [
  ['current', 'Current cell'],
  ['queued', 'In queue'],
  ['visited', 'Done (number = distance)'],
  ['path', 'Shortest path'],
  ['wall', 'Wall'],
] as const;

export function Legend({ kind }: { kind: 'array' | 'grid' }) {
  const items = kind === 'array' ? ARRAY_ITEMS : GRID_ITEMS;
  return (
    <ul className="legend" aria-label="Colour key">
      {items.map(([key, label]) => (
        <li key={key}>
          <span className={`swatch swatch--${key}`} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}
