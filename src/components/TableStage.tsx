import type { CSSProperties } from 'react';
import type { TableView } from '../core/types';
import { STATE_MARK } from './Legend';

/**
 * A DP table. Cell states are keyed `${row},${col}`; headers can be highlighted
 * with `r${row}` / `c${col}` (e.g. the two letters being compared).
 */
export function TableStage({ view }: { view: TableView }) {
  const { rowHeaders, colHeaders, cells, states } = view;
  return (
    <table className="dp-table" style={{ '--cols': colHeaders.length + 1 } as CSSProperties}>
      <thead>
        <tr>
          <th aria-hidden="true" />
          {colHeaders.map((h, c) => (
            <th key={c} scope="col" className={`state-${states[`c${c}`] ?? 'default'}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {cells.map((row, r) => (
          <tr key={r}>
            <th scope="row" className={`state-${states[`r${r}`] ?? 'default'}`}>
              {rowHeaders[r]}
            </th>
            {row.map((v, c) => {
              const state = states[`${r},${c}`] ?? 'default';
              const mark = STATE_MARK[state as keyof typeof STATE_MARK];
              return (
                <td key={c} className={`tcell state-${state}${v === null ? ' is-empty' : ''}`}>
                  {mark && (
                    <span className="array-mark" aria-hidden="true">
                      {mark}
                    </span>
                  )}
                  {v ?? <span className="sr-only">empty</span>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
