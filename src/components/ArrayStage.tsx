import type { CSSProperties } from 'react';
import type { ArrayView } from '../core/types';

/**
 * Elements are absolutely positioned by index and keyed by identity, so a swap
 * animates as two elements sliding past each other.
 */
export function ArrayStage({ view }: { view: ArrayView }) {
  const { values, display, pointers } = view;
  const n = values.length;
  const ids = view.ids ?? values.map((_, i) => i);
  const maxAbs = Math.max(1, ...values.map((v) => Math.abs(v)));

  // Several pointers on the same index stack downward.
  const rowAt = new Map<number, number>();
  const placed = pointers.map((p) => {
    const row = rowAt.get(p.index) ?? 0;
    rowAt.set(p.index, row + 1);
    return { ...p, row };
  });
  const pointerRows = Math.max(1, ...rowAt.values());

  const label = values.map((v, i) => `index ${i}: ${v}${view.states[i] ? ` (${view.states[i]})` : ''}`).join(', ');

  return (
    <div
      className={`array-stage array-stage--${display}`}
      style={{ '--n': n, '--pointer-rows': pointerRows } as CSSProperties}
      role="img"
      aria-label={`Array. ${label}`}
    >
      <div className="array-track">
        {values.map((v, i) => {
          const state = view.states[i] ?? 'default';
          const style = {
            '--i': i,
            '--h': display === 'bars' ? Math.max(0.12, Math.abs(v) / maxAbs) : 1,
          } as CSSProperties;
          return (
            <div key={ids[i]} className={`array-item state-${state}`} style={style}>
              <div className="array-box">
                <span className="array-value">{v}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="array-indices" aria-hidden="true">
        {values.map((_, i) => (
          <span key={i} style={{ '--i': i } as CSSProperties}>
            {i}
          </span>
        ))}
      </div>
      <div className="array-pointers" aria-hidden="true">
        {placed.map((p) => (
          <div
            key={p.label}
            className={`pointer pointer--${p.label.replace(/[^a-z]/gi, '')}`}
            style={{ '--i': p.index, '--row': p.row } as CSSProperties}
          >
            <span className="pointer-arrow">▲</span>
            <span className="pointer-label">{p.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
