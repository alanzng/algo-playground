import type { CSSProperties } from 'react';
import type { CellState } from '../core/types';

/** Every call in order, with what each returned once it has, like LeetCode's output. */
export function CallTape({ tape, current }: { tape: { label: string; out?: string }[]; current: number }) {
  return (
    <ol className="call-tape" aria-hidden="true">
      {tape.map((t, i) => (
        <li key={i} className={`call-chip ${i < current ? 'is-done' : i === current ? 'is-now' : 'is-next'}`}>
          <code>{t.label}</code>
          <span className={`call-out${t.out === '-1' ? ' is-miss' : ''}`}>{i <= current ? (t.out ?? '…') : ''}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The cache's hash map: one chip per key, saying what it points at (`ptr`),
 * plus a dashed chip for a key just looked up and not found. Room is kept for
 * `capacity + 2` chips, so the row never reflows.
 */
export function CacheMap({
  entries,
  probe,
  states,
  capacity,
  label = 'map',
}: {
  entries: { key: number; ptr: string }[];
  probe?: number;
  states: Partial<Record<string, CellState>>;
  capacity: number;
  label?: string;
}) {
  return (
    <div className="cache-row" aria-hidden="true">
      <span className="cache-label">
        {label}{' '}
        <span className="cache-count">
          {entries.length}/{capacity}
        </span>
      </span>
      <ul className="cache-map" style={{ '--cols': capacity + 2 } as CSSProperties}>
        {entries.map(({ key, ptr }) => (
          <li key={key} className={`cache-mkey state-${states[`m${key}`] ?? 'default'}`}>
            <span className="mono">{key}</span>
            <span className="cache-ptr">
              →<span className="cache-ptr-word"> {ptr}</span>
            </span>
          </li>
        ))}
        {entries.length === 0 && probe === undefined && <li className="cache-map-empty">empty</li>}
        {probe !== undefined && (
          <li key={`probe-${probe}`} className={`cache-mkey is-probe state-${states[`m${probe}`] ?? 'default'}`}>
            <span className="mono">{probe}</span>
            <span className="cache-ptr">
              ✗<span className="cache-ptr-word"> missing</span>
            </span>
          </li>
        )}
      </ul>
    </div>
  );
}
