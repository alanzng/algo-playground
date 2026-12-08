import type { CSSProperties } from 'react';
import type { ArrayView } from '../core/types';
import { STATE_MARK } from './Legend';

const STATE_WORDS: Record<string, string> = {
  compare: 'comparing',
  active: 'holding',
  swap: 'just moved',
  window: 'in window',
  sorted: 'sorted',
  found: 'answer',
  dim: 'ruled out',
};

/**
 * Elements are absolutely positioned by index and keyed by identity, so a swap
 * animates as two elements sliding past each other.
 *
 * `pointerRows` is fixed per run (not per step) so the stage height never jumps.
 */
export function ArrayStage({ view, pointerRows }: { view: ArrayView; pointerRows: number }) {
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

  const pointerText = (i: number) =>
    pointers
      .filter((p) => p.index === i)
      .map((p) => p.label)
      .join(' and ');
  const label = values
    .map((v, i) => {
      const parts = [STATE_WORDS[view.states[i] ?? ''], pointerText(i) && `${pointerText(i)} here`].filter(Boolean);
      return `[${i}] ${v}${parts.length ? ` (${parts.join(', ')})` : ''}`;
    })
    .join('; ');

  return (
    <div
      className={`array-stage array-stage--${display}`}
      style={{ '--n': n, '--pointer-rows': Math.max(1, pointerRows) } as CSSProperties}
      role="img"
      aria-label={`Array: ${label}`}
    >
      <div className="array-track">
        {values.map((v, i) => {
          const state = view.states[i] ?? 'default';
          const style = {
            '--i': i,
            '--h': display === 'bars' ? Math.max(0.12, Math.abs(v) / maxAbs) : 1,
          } as CSSProperties;
          const mark = STATE_MARK[state as keyof typeof STATE_MARK];
          return (
            <div key={ids[i]} className={`array-item state-${state}`} style={style}>
              <div className="array-box">
                {mark && (
                  <span className="array-mark" aria-hidden="true">
                    {mark}
                  </span>
                )}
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
