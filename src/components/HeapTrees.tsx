import type { CSSProperties } from 'react';
import type { CellState } from '../core/types';
import { STATE_MARK } from './Legend';

export interface HeapItem {
  id: number;
  value: number;
  /** Text to show instead of the value, e.g. "+5". */
  label?: string;
  /** A smaller second line, e.g. the project's name. */
  sub?: string;
}

/** One heap and its title, e.g. lo · max-heap, "smaller half". */
export interface HeapSide {
  name: string;
  kind: 'min-heap' | 'max-heap';
  hint: string;
  items: HeapItem[];
}

/** The two halves of the median pages: lo, a max-heap, and hi, a min-heap. */
export const halves = (lo: HeapItem[], hi: HeapItem[]) => ({
  left: { name: 'lo', kind: 'max-heap', hint: 'smaller half', items: lo } satisfies HeapSide,
  right: { name: 'hi', kind: 'min-heap', hint: 'larger half', items: hi } satisfies HeapSide,
});

/** Side by side, the horizontal share of the field: the left tree, the hand column, the right tree. */
const LEFT: [number, number] = [0, 0.43];
const RIGHT: [number, number] = [0.57, 1];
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
 * Two heaps as trees, roots on top, side by side with a hand column between
 * them for an item popped from one and not yet pushed anywhere. Every item is
 * keyed by id in one field, so it slides when a sift moves it or it crosses
 * over. Four-row trees on a narrow stage stack instead: left, the hand row,
 * then right.
 *
 * `rows` is fixed per run, so the field keeps one height while stepping:
 * the most rows either heap needs. Stacked, each tree takes only its own
 * most, `stackRows`, when one heap stays much smaller than the other.
 * State and note keys are 'n<id>'. Items in `dead` are struck through.
 */
export function HeapTrees({
  left,
  right,
  loose,
  states,
  notes,
  rows,
  stackRows = { left: rows, right: rows },
  dead,
}: {
  left: HeapSide;
  right: HeapSide;
  loose?: HeapItem;
  states: Partial<Record<string, CellState>>;
  notes: Partial<Record<string, string>>;
  rows: number;
  stackRows?: { left: number; right: number };
  dead?: number[];
}) {
  const nodes = [
    ...left.items.map((it, i) => {
      const wide = place(i, LEFT);
      const stack = place(i, FULL);
      return { ...it, fx: wide.x, r: wide.row, sx: stack.x, t: 1, sr: stack.row };
    }),
    ...right.items.map((it, i) => {
      const wide = place(i, RIGHT);
      const stack = place(i, FULL);
      return { ...it, fx: wide.x, r: wide.row, sx: stack.x, t: 2, sr: stackRows.left + 1 + stack.row };
    }),
    ...(loose ? [{ ...loose, fx: HAND, r: 0, sx: HAND, t: 1, sr: stackRows.left }] : []),
  ].sort((a, b) => a.id - b.id); // a stable DOM order, so a move never re-inserts a node
  const twoLine = nodes.some((n) => n.sub !== undefined);

  const title = (side: HeapSide, where: 'left' | 'right') => (
    <p className={`heap-title heap-title--${where}`}>
      <span>
        <span className="heap-name">{side.name}</span> · {side.kind}
      </span>
      <span className="heap-sub">{side.hint}</span>
    </p>
  );

  return (
    <div className="heap-area" aria-hidden="true">
      <div
        className={`heap-field${rows >= 4 ? ' is-deep' : ''}${twoLine ? ' is-two-line' : ''}`}
        style={
          {
            '--rows': rows,
            '--rows-left': stackRows.left,
            '--rows-right': stackRows.right,
            '--leaves': 2 ** (rows - 1),
          } as CSSProperties
        }
      >
        {title(left, 'left')}
        <p className="heap-title heap-title--hand">
          <span className="heap-sub">in hand</span>
        </p>
        {title(right, 'right')}

        <Edges size={left.items.length} side={LEFT} rows={rows} className="heap-edges--wide" />
        <Edges size={right.items.length} side={RIGHT} rows={rows} className="heap-edges--wide" />
        <Edges size={left.items.length} side={FULL} rows={stackRows.left} className="heap-edges--stack-left" />
        <Edges size={right.items.length} side={FULL} rows={stackRows.right} className="heap-edges--stack-right" />
        {!left.items.length && <p className="heap-empty heap-empty--left">empty</p>}
        {!right.items.length && <p className="heap-empty heap-empty--right">empty</p>}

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
                <span className="heap-num">{n.label ?? n.value}</span>
                {n.sub !== undefined && <span className="heap-num-sub">{n.sub}</span>}
              </div>
              {note && <span className="heap-note">{note}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
