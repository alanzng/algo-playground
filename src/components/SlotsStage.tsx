import { useEffect, useRef, type CSSProperties } from 'react';
import type { CellState, SlotsView } from '../core/types';
import { MONTH_DAYS, slotLabel } from '../algorithms/birthdayMath';
import { STATE_MARK } from './Legend';

/** Up to this many slots each gets its own element; above it, one canvas. */
const DOM_LIMIT = 1000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The space of possible values filling up, beside the chance of a match.
 * Layout is fixed for a run, so the stage keeps its height while stepping.
 */
export function SlotsStage({ view }: { view: SlotsView }) {
  const { size, occupied, states, curve, checked } = view;
  const taken = new Set(occupied);
  const stateOf = (slot: number): CellState | 'taken' | 'default' => states[slot] ?? (taken.has(slot) ? 'taken' : 'default');

  const special = Object.entries(states).map(([k, s]) => ({ slot: Number(k), state: s as CellState }));
  const found = special.find((s) => s.state === 'found');
  const active = special.find((s) => s.state === 'active');
  const p = curve[checked].p;

  const readout = found
    ? `${STATE_MARK.found} Shared: ${slotLabel(size, found.slot)}`
    : active
      ? `Just drawn: ${slotLabel(size, active.slot)}`
      : `${occupied.length} of ${size.toLocaleString('en-US')} taken`;

  const aria =
    `${size.toLocaleString('en-US')} possible values, ${occupied.length} taken, chance of a match so far ${(p * 100).toFixed(1)}%` +
    (found ? `; shared value ${slotLabel(size, found.slot)}` : '');

  return (
    <div className="slots-stage" role="img" aria-label={aria}>
      <div className="slots-side">
        {view.layout === 'calendar' ? (
          <Calendar stateOf={stateOf} />
        ) : size <= DOM_LIMIT ? (
          <DomGrid size={size} stateOf={stateOf} />
        ) : (
          <CanvasGrid view={view} />
        )}
        <p className={`slots-readout${found ? ' is-found' : ''}`} aria-hidden="true">
          {readout}
        </p>
      </div>
      <Curve view={view} />
    </div>
  );
}

type StateOf = (slot: number) => CellState | 'taken' | 'default';

function Slot({ state }: { state: ReturnType<StateOf> }) {
  return <span className={`slot slot--${state}`}>{state === 'found' ? STATE_MARK.found : null}</span>;
}

function Calendar({ stateOf }: { stateOf: StateOf }) {
  let start = 0;
  return (
    <div className="slots-calendar" aria-hidden="true">
      {MONTH_DAYS.map((days, m) => {
        const first = start;
        start += days;
        return (
          <div key={m} className="slots-month">
            <span className="slots-month-name">{MONTHS[m]}</span>
            {Array.from({ length: days }, (_, d) => (
              <Slot key={d} state={stateOf(first + d)} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function DomGrid({ size, stateOf }: { size: number; stateOf: StateOf }) {
  const cols = Math.ceil(Math.sqrt(size));
  return (
    <div className="slots-grid" style={{ '--cols': cols } as CSSProperties} aria-hidden="true">
      {Array.from({ length: size }, (_, i) => (
        <Slot key={i} state={stateOf(i)} />
      ))}
    </div>
  );
}

/** Canvas resolution, independent of the slot count, so dots stay crisp. */
const CANVAS_W = 512;

/** A cell per value; the newest and shared values are drawn as large dots. */
function CanvasGrid({ view }: { view: SlotsView }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cols = Math.ceil(Math.sqrt(view.size));
  const rows = Math.ceil(view.size / cols);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const css = getComputedStyle(canvas);
    const color = (name: string) => css.getPropertyValue(name).trim();
    const scale = canvas.width / cols;
    // Canvas pixels per CSS pixel, so dots keep a readable on-screen size.
    const px = canvas.width / (canvas.clientWidth || canvas.width);

    // Paint only real slots: the last row may be partly empty.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color('--surface-2');
    const fullRows = Math.floor(view.size / cols);
    ctx.fillRect(0, 0, canvas.width, fullRows * scale);
    ctx.fillRect(0, fullRows * scale, (view.size % cols) * scale, scale);
    // Taken: like the legend swatch (tinted fill, green outline) when cells are big
    // enough to show it; otherwise a solid dot at least 2 CSS px wide.
    const sorted = color('--st-sorted');
    const outlined = scale >= 6 * px;
    const dot = Math.max(scale, 2 * px);
    for (const s of view.occupied) {
      const x = (s % cols) * scale;
      const y = Math.floor(s / cols) * scale;
      if (outlined) {
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = sorted;
        ctx.fillRect(x, y, scale, scale);
        ctx.globalAlpha = 1;
        ctx.lineWidth = px;
        ctx.strokeStyle = sorted;
        ctx.strokeRect(x + px / 2, y + px / 2, scale - px, scale - px);
      } else {
        ctx.fillStyle = sorted;
        ctx.fillRect(x, y, dot, dot);
      }
    }

    for (const [k, state] of Object.entries(view.states)) {
      const s = Number(k);
      const cx = (s % cols) * scale + scale / 2;
      const cy = Math.floor(s / cols) * scale + scale / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, (state === 'found' ? 7 : 5) * px, 0, Math.PI * 2);
      ctx.fillStyle = color(state === 'found' ? '--st-found' : '--st-active');
      ctx.fill();
      ctx.lineWidth = 1.5 * px;
      ctx.strokeStyle = color('--text');
      ctx.stroke();
    }
  }, [view, cols]);

  return (
    <canvas
      ref={ref}
      className="slots-canvas"
      width={CANVAS_W}
      height={Math.round((CANVAS_W * rows) / cols)}
      style={{ aspectRatio: `${cols} / ${rows}` }}
      aria-hidden="true"
    />
  );
}

const W = 320;
const H = 210;
const PAD = { l: 44, r: 12, t: 14, b: 34 };

function Curve({ view }: { view: SlotsView }) {
  const { curve, halfPoint, checked } = view;
  const maxN = curve.length - 1;
  const x = (n: number) => PAD.l + (n / maxN) * (W - PAD.l - PAD.r);
  const y = (p: number) => H - PAD.b - p * (H - PAD.t - PAD.b);
  const line = (pts: typeof curve) => pts.map((pt) => `${x(pt.n).toFixed(1)},${y(pt.p).toFixed(1)}`).join(' ');
  const here = curve[checked];

  return (
    <svg className="slots-curve" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {/* axes */}
      <line className="curve-axis" x1={PAD.l} y1={y(0)} x2={W - PAD.r} y2={y(0)} />
      <line className="curve-axis" x1={PAD.l} y1={y(0)} x2={PAD.l} y2={y(1)} />
      {[0, 0.5, 1].map((p) => (
        <text key={p} className="curve-tick" x={PAD.l - 6} y={y(p) + 4} textAnchor="end">
          {p * 100}%
        </text>
      ))}
      {[0, maxN].map((n) => (
        <text key={n} className="curve-tick" x={x(n)} y={y(0) + 16} textAnchor="middle">
          {n}
        </text>
      ))}
      <text className="curve-axis-label" x={(PAD.l + W - PAD.r) / 2} y={H - 4} textAnchor="middle">
        people
      </text>
      <text className="curve-axis-label" transform={`translate(12 ${(PAD.t + H - PAD.b) / 2}) rotate(-90)`} textAnchor="middle">
        chance of a match
      </text>

      {/* the 50% point */}
      <line className="curve-half" x1={PAD.l} y1={y(0.5)} x2={x(halfPoint)} y2={y(0.5)} />
      <line className="curve-half" x1={x(halfPoint)} y1={y(0.5)} x2={x(halfPoint)} y2={y(0)} />
      <text className="curve-half-label" x={x(halfPoint) + 6} y={y(0.5) + 16}>
        50% at {halfPoint}
      </text>

      {/* whole curve, then the part already walked */}
      <polyline className="curve-ahead" points={line(curve)} />
      <polyline className="curve-done" points={line(curve.slice(0, Math.max(1, here.n + 1)))} />
      <circle className="curve-marker" cx={x(here.n)} cy={y(here.p)} r={5} />
      <text className="curve-marker-label" x={x(here.n)} y={y(here.p) - 10} textAnchor={here.n > maxN * 0.8 ? 'end' : 'middle'}>
        {(here.p * 100).toFixed(1)}%
      </text>
    </svg>
  );
}
