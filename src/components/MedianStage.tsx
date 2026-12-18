import type { CSSProperties } from 'react';
import type { CellState, MedianView } from '../core/types';
import { STATE_MARK } from './Legend';
import { CallTape } from './CacheParts';

/** Horizontal share of the field: lo's tree, the hand column between, hi's tree. */
const LO: [number, number] = [0, 0.43];
const HI: [number, number] = [0.57, 1];
const HAND = 0.5;

/** Where heap index i sits: x as a share of the field's width, y as a tree row. */
function place(i: number, [start, end]: [number, number]) {
  const row = Math.floor(Math.log2(i + 1));
  const across = i - (2 ** row - 1);
  return { fx: start + ((across + 0.5) / 2 ** row) * (end - start), row };
}

/**
 * The two heaps as trees side by side, lo (max-heap) on the left and hi
 * (min-heap) on the right, roots on top. A number popped from one heap waits
 * in the hand column between them. Every number is keyed by id in one field,
 * so it slides when a sift moves it or it crosses to the other heap. Below,
 * the same numbers in sorted order, with the two halves marked when lo and hi
 * split them cleanly.
 */
export function MedianStage({ view }: { view: MedianView }) {
  const { tape, current, lo, hi, loose, median, states, notes, rows, most } = view;

  const nodes = [
    ...lo.map((it, i) => ({ ...it, ...place(i, LO) })),
    ...hi.map((it, i) => ({ ...it, ...place(i, HI) })),
    ...(loose ? [{ ...loose, fx: HAND, row: 0 }] : []),
  ].sort((a, b) => a.id - b.id); // a stable DOM order, so a move never re-inserts a node

  const edges = (name: string, size: number, side: [number, number]) =>
    Array.from({ length: Math.max(0, size - 1) }, (_, k) => ({
      key: `${name}${k + 1}`,
      child: place(k + 1, side),
      parent: place(k >> 1, side),
    }));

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

      <div className="mf-area" aria-hidden="true">
        <div className="mf-field" style={{ '--rows': rows, '--leaves': 2 ** (rows - 1) } as CSSProperties}>
          <p className="mf-title" style={{ '--fx': (LO[0] + LO[1]) / 2 } as CSSProperties}>
            <span>
              <span className="mf-name">lo</span> · max-heap
            </span>
            <span className="mf-sub">smaller half</span>
          </p>
          <p className="mf-title" style={{ '--fx': HAND } as CSSProperties}>
            <span className="mf-sub">in hand</span>
          </p>
          <p className="mf-title" style={{ '--fx': (HI[0] + HI[1]) / 2 } as CSSProperties}>
            <span>
              <span className="mf-name">hi</span> · min-heap
            </span>
            <span className="mf-sub">larger half</span>
          </p>

          <svg className="mf-edges" viewBox={`0 0 100 ${rows}`} preserveAspectRatio="none">
            {[...edges('lo', lo.length, LO), ...edges('hi', hi.length, HI)].map(({ key, child, parent }) => (
              <line
                key={key}
                x1={parent.fx * 100}
                y1={parent.row + 0.5}
                x2={child.fx * 100}
                y2={child.row + 0.5}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          {!lo.length && <p className="mf-empty" style={{ '--fx': (LO[0] + LO[1]) / 2 } as CSSProperties}>empty</p>}
          {!hi.length && <p className="mf-empty" style={{ '--fx': (HI[0] + HI[1]) / 2 } as CSSProperties}>empty</p>}

          {nodes.map((n) => {
            const state: CellState = states[`n${n.id}`] ?? 'default';
            const mark = STATE_MARK[state as keyof typeof STATE_MARK];
            const note = notes[`n${n.id}`];
            return (
              <div
                key={n.id}
                className={`mf-node cache-node state-${state}${loose?.id === n.id ? ' is-loose' : ''}`}
                style={{ '--fx': n.fx, '--r': n.row } as CSSProperties}
              >
                <div className="cache-box">
                  {mark && <span className="array-mark">{mark}</span>}
                  <span className="mf-num">{n.value}</span>
                </div>
                {note && <span className="mf-note">{note}</span>}
              </div>
            );
          })}
        </div>
      </div>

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
                    <span className="mf-num">{it.value}</span>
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
