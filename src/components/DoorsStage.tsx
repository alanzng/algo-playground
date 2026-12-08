import type { CSSProperties } from 'react';
import { Car } from 'lucide-react';
import type { DoorsView } from '../core/types';

/** Up to this many doors each gets a full card; above it, a compact grid. */
const CARD_LIMIT = 5;

/**
 * Doors on the left, the win rates of staying and switching on the right.
 * Colours match across both: your pick and the "stay" line are blue, the door
 * left closed and the "switch" line are amber.
 */
export function DoorsStage({ view }: { view: DoorsView }) {
  const { doors, pick, car, keep, opened, revealed, series, played } = view;
  const open = new Set(opened);
  const now = played ? series[played - 1] : undefined;

  const readout = revealed
    ? car === pick
      ? `Car behind door ${car}: staying wins`
      : car === keep
        ? `Car behind door ${car}: switching wins`
        : `Car behind opened door ${car}: game doesn't count`
    : keep !== undefined
      ? `Your door ${pick} or door ${keep}?`
      : pick !== undefined
        ? `You picked door ${pick}`
        : 'Car placed at random';

  const aria =
    `${doors} doors. ${readout}. ` +
    (now
      ? `After ${played} counted games, switching has won ${pct(now.switch)} and staying ${pct(now.stay)}.`
      : 'No games counted yet.');

  return (
    <div className="doors-stage" role="img" aria-label={aria}>
      <div className="doors-side">
        <div
          className={`doors doors--${doors <= CARD_LIMIT ? 'cards' : 'grid'}`}
          style={{ '--cols': Math.ceil(Math.sqrt(doors)) } as CSSProperties}
          aria-hidden="true"
        >
          {Array.from({ length: doors }, (_, i) => {
            const d = i + 1;
            const state = view.states[d] ?? 'default';
            const isOpen = open.has(d) || (revealed && d !== pick && d !== keep);
            const showCar = d === car && (revealed || open.has(d));
            return (
              <div key={d} className={`door state-${state}${isOpen || revealed ? ' is-open' : ''}`}>
                <span className="door-num">{d}</span>
                {doors <= CARD_LIMIT && (
                  <span className="door-face">
                    {showCar ? (
                      <>
                        <Car size={22} aria-hidden="true" />
                        Car
                      </>
                    ) : isOpen || revealed ? (
                      'Goat'
                    ) : d === car ? (
                      <span className="door-peek">car (hidden)</span>
                    ) : null}
                  </span>
                )}
                {doors <= CARD_LIMIT && (
                  <span className="door-tag">{d === pick ? 'You' : d === keep ? 'Switch?' : ''}</span>
                )}
                {doors > CARD_LIMIT && showCar && <span className="door-mark">✓</span>}
              </div>
            );
          })}
        </div>
        <p className={`doors-readout${revealed ? ' is-revealed' : ''}`} aria-hidden="true">
          {readout}
        </p>
      </div>
      <Rates view={view} />
    </div>
  );
}

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;

const W = 320;
const H = 210;
const PAD = { l: 44, r: 64, t: 14, b: 34 };

function Rates({ view }: { view: DoorsView }) {
  const { series, played, theory } = view;
  const maxN = Math.max(1, series.length);
  const x = (n: number) => PAD.l + (n / maxN) * (W - PAD.l - PAD.r);
  const y = (p: number) => H - PAD.b - p * (H - PAD.t - PAD.b);
  const shown = series.slice(0, played);
  const line = (key: 'stay' | 'switch') =>
    shown.map((pt) => `${x(pt.game).toFixed(1)},${y(pt[key]).toFixed(1)}`).join(' ');
  const now = shown[shown.length - 1];
  // Labels sit right of the points early in the run, left of them later.
  const right = !!now && now.game < maxN * 0.5;
  const labelX = now ? x(now.game) + (right ? 8 : -8) : 0;
  const anchor = right ? 'start' : 'end';
  const fraction = (p: number) => (Math.abs(p - 1 / 3) < 1e-9 ? '1/3' : Math.abs(p - 2 / 3) < 1e-9 ? '2/3' : pct(p).replace('.0%', '%'));
  // The higher line's label goes above its point and the lower one's below, so
  // they never collide (even when the lines meet) and clear the theory lines.
  const labelY = (key: 'stay' | 'switch') => {
    if (!now) return 0;
    const other = key === 'switch' ? 'stay' : 'switch';
    const higher = now[key] > now[other] || (now[key] === now[other] && key === 'switch');
    const below = y(now[key]) + 17;
    // At 0% "below" would sit on the axis labels: go above instead.
    return higher || below > y(0) - 4 ? y(now[key]) - 9 : below;
  };

  return (
    <svg className="slots-curve doors-rates" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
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
        games counted
      </text>
      <text className="curve-axis-label" transform={`translate(12 ${(PAD.t + H - PAD.b) / 2}) rotate(-90)`} textAnchor="middle">
        win rate
      </text>

      {/* long-run rates */}
      {(['switch', 'stay'] as const).map((k) => (
        <g key={k}>
          <line className={`rates-theory rates-theory--${k}`} x1={PAD.l} y1={y(theory[k])} x2={W - PAD.r} y2={y(theory[k])} />
          {k === 'switch' || theory.stay !== theory.switch ? (
            <text className="curve-tick" x={W - PAD.r + 4} y={y(theory[k]) + 4}>
              {fraction(theory[k])}
            </text>
          ) : null}
        </g>
      ))}

      {shown.length > 1 && <polyline className="rates-line rates-line--stay" points={line('stay')} />}
      {shown.length > 1 && <polyline className="rates-line rates-line--switch" points={line('switch')} />}
      {now && (
        <>
          <circle className="rates-dot rates-dot--stay" cx={x(now.game)} cy={y(now.stay)} r={4} />
          <circle className="rates-dot rates-dot--switch" cx={x(now.game)} cy={y(now.switch)} r={4} />
          <text className="rates-label rates-label--switch" x={labelX} y={labelY('switch')} textAnchor={anchor}>
            switch {pct(now.switch)}
          </text>
          <text className="rates-label rates-label--stay" x={labelX} y={labelY('stay')} textAnchor={anchor}>
            stay {pct(now.stay)}
          </text>
        </>
      )}
    </svg>
  );
}
