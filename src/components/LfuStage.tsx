import type { CSSProperties } from 'react';
import type { CellState, LfuView } from '../core/types';
import { STATE_MARK } from './Legend';
import { CacheMap, CallTape } from './CacheParts';

/**
 * One column per bucket, lowest use count on the left; inside a column, the
 * oldest key is on top, so eviction takes the top of the "min" column. A key
 * being moved floats in the row above the columns, over the bucket it is
 * leaving or joining, then drops into place. Keys and columns are absolutely
 * placed and keyed, so they slide when buckets come and go.
 */
export function LfuStage({ view }: { view: LfuView }) {
  const { capacity, tape, current, nodes, probe, buckets, minFreq, loose, states, notes } = view;
  const valueOf = new Map(nodes.map((n) => [n.key, n.value]));

  const items: { key: number; value: number; x: number; y: number }[] = [];
  buckets.forEach((b, x) => b.keys.forEach((key, y) => items.push({ key, value: valueOf.get(key)!, x, y })));
  if (loose) items.push({ key: loose.key, value: loose.value, x: buckets.filter((b) => b.freq < loose.freq).length, y: -1 });
  // A stable DOM order, so moving a key never re-inserts it and cuts its slide short.
  items.sort((a, b) => a.key - b.key);

  const running = tape[current];
  const aria =
    `${running ? `Call ${current + 1} of ${tape.length}: ${running.label}.` : `All ${tape.length} calls done.`} ` +
    `min_freq ${minFreq}. ` +
    (buckets.length
      ? `Buckets, oldest key first: ${buckets.map((b) => `used ${b.freq} times: ${b.keys.join(', ') || 'empty'}`).join('; ')}.`
      : 'No buckets yet.') +
    (loose ? ` Key ${loose.key} is out of the buckets${notes[`n${loose.key}`] ? ` (${notes[`n${loose.key}`]})` : ''}.` : '');

  return (
    <div className="cache-stage" role="img" aria-label={aria}>
      <CallTape tape={tape} current={current} />
      <CacheMap
        label="nodes"
        entries={nodes.map((n) => ({ key: n.key, ptr: `[${n.value}, ${n.freq}]` }))}
        probe={probe}
        states={states}
        capacity={capacity}
      />

      <div className="cache-row cache-row--list" aria-hidden="true">
        <span className="cache-label">
          buckets <span className="cache-hint">oldest on top</span>
        </span>
        <div className="lfu-area">
          <div className="lfu-grid" style={{ '--cols': capacity, '--rows': capacity } as CSSProperties}>
            {buckets.map((b, x) => (
              <div
                key={`f${b.freq}`}
                className={`lfu-lane${b.freq === minFreq ? ' is-min' : ''}`}
                style={{ '--x': x } as CSSProperties}
              >
                <span className="lfu-freq">
                  <span className="lfu-freq-word">used </span>
                  {b.freq}×
                  {b.freq === minFreq && <span className="lfu-min">min</span>}
                </span>
              </div>
            ))}
            {!buckets.length && !loose && <p className="lfu-empty">no keys yet</p>}
            {items.map((it) => {
              const state: CellState = states[`n${it.key}`] ?? 'default';
              const mark = STATE_MARK[state as keyof typeof STATE_MARK];
              const note = notes[`n${it.key}`];
              return (
                <div
                  key={it.key}
                  className={`lfu-item cache-node state-${state}${it.y < 0 ? ' is-loose' : ''}`}
                  style={{ '--x': it.x, '--y': Math.max(it.y, 0), '--hand': it.y < 0 ? 1 : 0 } as CSSProperties}
                >
                  <div className="cache-box">
                    {mark && <span className="array-mark">{mark}</span>}
                    <span className="cache-key">{it.key}</span>
                    <span className="cache-val">
                      <span className="cache-val-word">val </span>
                      {it.value}
                    </span>
                  </div>
                  {note && <span className="lfu-note">{note}</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
