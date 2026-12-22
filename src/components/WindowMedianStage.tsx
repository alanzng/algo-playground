import type { CSSProperties } from 'react';
import type { ArrayView, CellState, WindowMedianView } from '../core/types';
import { ArrayStage } from './ArrayStage';
import { HeapTrees, halves } from './HeapTrees';
import { STATE_MARK } from './Legend';

/**
 * The array with the window highlighted, the two heaps (dead numbers struck
 * through, still inside), what dead is waiting to delete, and the medians so
 * far.
 */
export function WindowMedianStage({ view }: { view: WindowMedianView }) {
  const { nums, k, pointers, lo, hi, loose, dead, pending, result, states, notes, rows, stackRows } = view;

  const array: ArrayView = {
    kind: 'array',
    display: 'cells',
    values: nums,
    states: Object.fromEntries(nums.map((_, i) => [i, states[`a${i}`] ?? 'default'])),
    pointers,
  };
  const windows = nums.length - k + 1;
  const live = (h: typeof lo) => h.filter((it) => !dead.includes(it.id)).map((it) => it.value);
  const aria =
    `Array ${nums.join(', ')}, window size ${k}. ` +
    `lo, the smaller half, as a max-heap: ${lo.length ? lo.map((it) => it.value).join(', ') : 'empty'}; live: ${live(lo).join(', ') || 'none'}. ` +
    `hi, the larger half, as a min-heap: ${hi.length ? hi.map((it) => it.value).join(', ') : 'empty'}; live: ${live(hi).join(', ') || 'none'}. ` +
    (loose ? `${loose.value} is in hand. ` : '') +
    `Waiting to be deleted: ${pending.length ? pending.map((p) => `${p.value} times ${p.count}`).join(', ') : 'nothing'}. ` +
    `Medians so far: ${result.join(', ') || 'none'}.`;

  return (
    <div className="cache-stage" role="img" aria-label={aria}>
      <div className="cache-row wm-row" aria-hidden="true">
        <span className="cache-label">
          nums <span className="cache-count">k = {k}</span>
        </span>
        <div className="wm-array">
          <ArrayStage view={array} pointerRows={1} />
        </div>
      </div>

      <HeapTrees
        {...halves(lo, hi)}
        loose={loose}
        states={states}
        notes={notes}
        rows={rows}
        stackRows={{ left: stackRows.lo, right: stackRows.hi }}
        dead={dead}
      />

      <div className="cache-row wm-row" aria-hidden="true">
        <span className="cache-label">
          dead <span className="cache-hint">to delete</span>
        </span>
        <ul className="wm-chips">
          {pending.length ? (
            pending.map((p) => (
              <li key={p.value} className="wm-dead">
                <span className="wm-dead-value">{p.value}</span>
                <span className="wm-dead-count">×{p.count}</span>
              </li>
            ))
          ) : (
            <li className="wm-none">nothing waiting</li>
          )}
        </ul>
      </div>

      <div className="cache-row wm-row" aria-hidden="true">
        <span className="cache-label">
          res{' '}
          <span className="cache-count">
            {result.length}/{windows}
          </span>
        </span>
        <ul className="wm-chips wm-result" style={{ '--cols': windows } as CSSProperties}>
          {Array.from({ length: windows }, (_, j) => {
            const state: CellState = states[`r${j}`] ?? 'default';
            const mark = STATE_MARK[state as keyof typeof STATE_MARK];
            return (
              <li key={j} className={`wm-res cache-node state-${state}${j < result.length ? '' : ' is-empty'}`}>
                <div className="cache-box">
                  {mark && <span className="array-mark">{mark}</span>}
                  <span className="heap-num">{result[j] ?? ''}</span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
