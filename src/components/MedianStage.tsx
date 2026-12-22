import type { CSSProperties } from 'react';
import type { CellState, MedianView } from '../core/types';
import { CallTape } from './CacheParts';
import { HeapTrees, halves } from './HeapTrees';

/**
 * The call tape, the two heaps, then the same numbers in sorted order, with
 * the two halves marked when lo and hi split them cleanly, and the median.
 */
export function MedianStage({ view }: { view: MedianView }) {
  const { tape, current, lo, hi, loose, median, states, notes, rows, most } = view;

  // Sorted row. Ties put lo's numbers first, so when every number in lo is
  // ≤ every number in hi, lo's are exactly the first len(lo): the halves.
  const sorted = [
    ...lo.map((it) => ({ ...it, side: 0 })),
    ...(loose ? [{ ...loose, side: 1 }] : []),
    ...hi.map((it) => ({ ...it, side: 2 })),
  ].sort((a, b) => a.value - b.value || a.side - b.side || a.id - b.id);
  const clean = !loose && lo.length > 0 && sorted.slice(0, lo.length).every((it) => it.side === 0);

  const odd = lo.length > hi.length;
  const running = tape[current];
  const aria =
    `${running ? `Call ${current + 1} of ${tape.length}: ${running.label}.` : `All ${tape.length} calls done.`} ` +
    `lo, the smaller half, as a max-heap: ${lo.length ? `${lo.map((it) => it.value).join(', ')}, top ${lo[0].value}` : 'empty'}. ` +
    `hi, the larger half, as a min-heap: ${hi.length ? `${hi.map((it) => it.value).join(', ')}, top ${hi[0].value}` : 'empty'}.` +
    (loose ? ` ${loose.value} is in hand, between the heaps.` : '') +
    (median && median !== '?' ? ` Median ${median}.` : '');

  return (
    <div className="cache-stage" role="img" aria-label={aria}>
      <CallTape tape={tape} current={current} />

      <HeapTrees {...halves(lo, hi)} loose={loose} states={states} notes={notes} rows={rows} />

      <div className="cache-row mf-sorted-row" aria-hidden="true">
        <span className="cache-label">
          sorted <span className="cache-hint">to compare</span>
        </span>
        <div className="mf-sorted">
          <div className="mf-strip" style={{ '--most': Math.max(most, 1) } as CSSProperties}>
            {sorted.map((it, i) => {
              const state: CellState = states[`n${it.id}`] ?? 'default';
              return (
                <div key={it.id} className={`mf-chip cache-node state-${state}`} style={{ '--i': i } as CSSProperties}>
                  <div className="cache-box">
                    <span className="heap-num">{it.value}</span>
                  </div>
                </div>
              );
            })}
            {clean && (
              <>
                <span className="mf-half" style={{ '--from': 0, '--span': lo.length } as CSSProperties}>
                  lo
                </span>
                {hi.length > 0 && (
                  <span className="mf-half" style={{ '--from': lo.length, '--span': hi.length } as CSSProperties}>
                    hi
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="cache-row" aria-hidden="true">
        <span className="cache-label">median</span>
        <p className={`mf-median${median === undefined ? '' : median === '?' ? ' is-asking' : ' is-answer'}`}>
          {median === undefined ? (
            <span className="mf-median-hint">asked by findMedian()</span>
          ) : (
            <>
              <span className="mf-median-value">{median}</span>
              <span className="mf-median-hint">{median === '?' ? 'reading the tops…' : odd ? "lo's top" : 'average of both tops'}</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
