import type { CSSProperties } from 'react';
import type { GridView } from '../core/types';

export function GridStage({ view }: { view: GridView }) {
  const rows = view.cells.length;
  const cols = view.cells[0]?.length ?? 0;
  return (
    <div
      className="grid-stage"
      style={{ '--cols': cols, '--rows': rows } as CSSProperties}
      role="img"
      aria-label={`Grid, ${rows} rows by ${cols} columns. The caption below describes each step.`}
    >
      {view.cells.flatMap((row, r) =>
        row.map((cell, c) => {
          const text = cell.type === 'start' ? 'S' : cell.type === 'end' ? 'E' : cell.type === 'wall' ? '' : (cell.value ?? '');
          return (
            <div key={`${r}-${c}`} className={`grid-cell type-${cell.type} gstate-${cell.state}`} title={`(${r},${c})`}>
              {text}
            </div>
          );
        }),
      )}
    </div>
  );
}
