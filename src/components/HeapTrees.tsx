import type { CSSProperties } from 'react';
import type { CellState } from '../core/types';
import { STATE_MARK } from './Legend';

export interface HeapItem {
  id: number;
  value: number;
}

/** Side by side, the horizontal share of the field: lo's tree, the hand column, hi's tree. */
const LO: [number, number] = [0, 0.43];
const HI: [number, number] = [0.57, 1];
const FULL: [number, number] = [0, 1];
const HAND = 0.5;

/** Where heap index i sits: x as a share of the width `side` spans, and its tree row. */
function place(i: number, [start, end]: [number, number]) {
  const row = Math.floor(Math.log2(i + 1));
  const across = i - (2 ** row - 1);
  return { x: start + ((across + 0.5) / 2 ** row) * (end - start), row };
}

function Edges({ size, side, rows, className }: { size: number; side: [number, number]; rows: number; className: string }) {
  return (
    <svg className={`heap-edges ${className}`} viewBox={`0 0 100 ${rows}`} preserveAspectRatio="none">
      {Array.from({ length: Math.max(0, size - 1) }, (_, k) => {
        const child = place(k + 1, side);
        const parent = place(k >> 1, side);
        return (
          <line
            key={k}
            x1={parent.x * 100}
            y1={parent.row + 0.5}
            x2={child.x * 100}
            y2={child.row + 0.5}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

/**
 * Two heaps as trees, roots on top: lo (a max-heap, the smaller half) and hi
 * (a min-heap, the larger half), side by side with a hand column between them
 * for a number popped from one and not yet pushed anywhere. Every number is
 * keyed by id in one field, so it slides when a sift moves it or it crosses
 * over. Four-row trees on a narrow stage stack instead: lo, the hand row, hi.
 *
 * `rows` is fixed per run, so the field keeps one height while stepping:
 * the most rows either heap needs. Stacked, each tree takes only its own
 * most, `stackRows`, when one heap stays much smaller than the other.
 * State and note keys are 'n<id>'. Numbers in `dead` are struck through.
 */
export function HeapTrees({
  lo,
  hi,
  loose,
  states,
  notes,
  rows,
  stackRows = { lo: rows, hi: rows },
  dead,
}: {
  lo: HeapItem[];
  hi: HeapItem[];
  loose?: HeapItem;
  states: Partial<Record<string, CellState>>;
  notes: Partial<Record<string, string>>;
  rows: number;
  stackRows?: { lo: number; hi: number };
  dead?: number[];
}) {
  const nodes = [
    ...lo.map((it, i) => {
      const wide = place(i, LO);
      const stack = place(i, FULL);
      return { ...it, fx: wide.x, r: wide.row, sx: stack.x, t: 1, sr: stack.row };
    }),
    ...hi.map((it, i) => {
      const wide = place(i, HI);
      const stack = place(i, FULL);
      return { ...it, fx: wide.x, r: wide.row, sx: stack.x, t: 2, sr: stackRows.lo + 1 + stack.row };
    }),
    ...(loose ? [{ ...loose, fx: HAND, r: 0, sx: HAND, t: 1, sr: stackRows.lo }] : []),
  ].sort((a, b) => a.id - b.id); // a stable DOM order, so a move never re-inserts a node

  return (
    <div className="heap-area" aria-hidden="true">
      <div
        className={`heap-field${rows >= 4 ? ' is-deep' : ''}`}
        style={
          {
            '--rows': rows,
            '--rows-lo': stackRows.lo,
            '--rows-hi': stackRows.hi,
            '--leaves': 2 ** (rows - 1),
          } as CSSProperties
        }
      >
        <p className="heap-title heap-title--lo">
          <span>
            <span className="heap-name">lo</span> · max-heap
          </span>
          <span className="heap-sub">smaller half</span>
        </p>
        <p className="heap-title heap-title--hand">
          <span className="heap-sub">in hand</span>
        </p>
        <p className="heap-title heap-title--hi">
          <span>
            <span className="heap-name">hi</span> · min-heap
          </span>
          <span className="heap-sub">larger half</span>
        </p>

        <Edges size={lo.length} side={LO} rows={rows} className="heap-edges--wide" />
        <Edges size={hi.length} side={HI} rows={rows} className="heap-edges--wide" />
        <Edges size={lo.length} side={FULL} rows={stackRows.lo} className="heap-edges--stack-lo" />
        <Edges size={hi.length} side={FULL} rows={stackRows.hi} className="heap-edges--stack-hi" />
        {!lo.length && <p className="heap-empty heap-empty--lo">empty</p>}
        {!hi.length && <p className="heap-empty heap-empty--hi">empty</p>}

        {nodes.map((n) => {
          const state: CellState = states[`n${n.id}`] ?? 'default';
          const mark = STATE_MARK[state as keyof typeof STATE_MARK];
          const note = notes[`n${n.id}`];
          return (
            <div
              key={n.id}
              className={`heap-node cache-node state-${state}${loose?.id === n.id ? ' is-loose' : ''}${dead?.includes(n.id) ? ' is-dead' : ''}`}
              style={{ '--fx': n.fx, '--r': n.r, '--sx': n.sx, '--t': n.t, '--sr': n.sr } as CSSProperties}
            >
              <div className="cache-box">
                {mark && <span className="array-mark">{mark}</span>}
                <span className="heap-num">{n.value}</span>
              </div>
              {note && <span className="heap-note">{note}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
