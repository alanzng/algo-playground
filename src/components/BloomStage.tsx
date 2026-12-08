import type { BloomView } from '../core/types';
import { labelText } from '../algorithms/bloomMath';

const VERDICT_TEXT = {
  no: 'definitely not',
  maybe: 'maybe: correct',
  'false-positive': 'maybe: false positive',
} as const;

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
/** Bit numbers padded with a figure space, so every chip is the same width. */
const pad = (b: number) => String(b).padStart(2, '\u2007');

/**
 * The bit array on the left (each touched bit labelled with the hashes that
 * point at it), the words, the tally and the false-positive curve on the right.
 */
export function BloomStage({ view }: { view: BloomView }) {
  const { m, k, bits, states, labels, phase, word, indexes, verdict, added, allWords, tally, curve, marker } = view;
  const inFilter = new Set(added);
  const set = bits.reduce((a, b) => a + b, 0);
  const verb = phase === 'add' ? 'add' : phase === 'check' ? 'check' : null;
  const header = verb && word !== undefined ? `${verb} "${word}"` : phase === 'done' ? 'all checks done' : 'empty filter';
  const verdictText = verdict ? VERDICT_TEXT[verdict] : '';
  const rate = curve[marker]?.p ?? 0;
  const aria =
    `${m} bits, ${set} set. ${header}` +
    (indexes.length ? `: ${indexes.map((b, i) => `h${i + 1} to bit ${b}`).join(', ')}` : '') +
    '. ' +
    (verdictText ? `${verdictText}. ` : '') +
    `Theoretical false-positive rate ${pct(rate)}.`;

  return (
    <div className="bloom-stage" role="img" aria-label={aria}>
      <div className="bloom-main" aria-hidden="true">
        <div className="bloom-header">
          <p className="bloom-word">{header}</p>
          {/* A slot for every hash, filled or not, so the chips wrap the same way on every step. */}
          <p className="bloom-chips">
            {Array.from({ length: k }, (_, i) => (
              <span key={i} className={`bloom-chip${i < indexes.length ? '' : ' is-empty'}`}>
                h{i + 1} → {i < indexes.length ? pad(indexes[i]) : '00'}
              </span>
            ))}
          </p>
        </div>
        <div className={`bloom-bits${m > 32 ? ' is-wide' : ''}`}>
          {bits.map((bit, i) => {
            const state = states[i] ?? 'default';
            const tags = labels[i];
            return (
              <div key={i} className={`bloom-bit state-${state}${bit ? ' is-set' : ''}`}>
                <span className="bloom-index">{i}</span>
                <span className="bloom-digit">{bit}</span>
                <span className="bloom-tag">{tags ? labelText(tags) : ''}</span>
              </div>
            );
          })}
        </div>
        <p className={`bloom-verdict${verdict ? ` bloom-verdict--${verdict}` : ''}`}>{verdictText || ' '}</p>
      </div>
      <div className="bloom-side" aria-hidden="true">
        <p className="bloom-added-title">
          Added ({added.length} of {allWords.length})
        </p>
        <ul className="bloom-added">
          {allWords.map((w) => (
            <li key={w} className={inFilter.has(w) ? 'is-in' : undefined}>
              {w}
            </li>
          ))}
        </ul>
        <dl className="bloom-tally">
          <div>
            <dt>definitely not</dt>
            <dd>{tally.no}</dd>
          </div>
          <div>
            <dt>maybe: correct</dt>
            <dd>{tally.maybe}</dd>
          </div>
          <div className="is-false">
            <dt>maybe: false positive</dt>
            <dd>{tally.falsePositive}</dd>
          </div>
        </dl>
        <Curve curve={curve} marker={marker} />
      </div>
    </div>
  );
}

const W = 300;
const H = 170;
const PAD = { l: 40, r: 16, t: 22, b: 34 };

function Curve({ curve, marker }: { curve: BloomView['curve']; marker: number }) {
  const maxN = Math.max(1, curve.length - 1);
  const x = (n: number) => PAD.l + (n / maxN) * (W - PAD.l - PAD.r);
  const y = (p: number) => H - PAD.b - p * (H - PAD.t - PAD.b);
  const pts = (to: number) =>
    curve
      .slice(0, to + 1)
      .map((pt) => `${x(pt.n).toFixed(1)},${y(pt.p).toFixed(1)}`)
      .join(' ');
  const now = curve[marker] ?? curve[0];
  const right = now.n < maxN * 0.6;

  return (
    <svg className="slots-curve bloom-curve" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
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
        words added
      </text>
      <text className="curve-axis-label" x={PAD.l} y={PAD.t - 10}>
        false-positive rate
      </text>
      <polyline className="curve-ahead" points={pts(curve.length - 1)} />
      {marker > 0 && <polyline className="curve-done" points={pts(marker)} />}
      <circle className="curve-marker" cx={x(now.n)} cy={y(now.p)} r={5} />
      <text
        className="curve-marker-label"
        x={x(now.n) + (right ? 9 : -9)}
        y={y(now.p) - 8}
        textAnchor={right ? 'start' : 'end'}
      >
        {pct(now.p)}
      </text>
    </svg>
  );
}
