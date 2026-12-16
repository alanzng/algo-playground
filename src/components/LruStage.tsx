import type { CSSProperties } from 'react';
import type { CellState, LruView } from '../core/types';
import { STATE_MARK } from './Legend';

interface Item {
  id: string;
  sentinel: boolean;
  text: string;
  value?: number;
  slot: number;
  /** 0 in the list, 1 floating above it (out of the list). */
  row: 0 | 1;
  /** Draw the ⇄ link to the next item. */
  linked: boolean;
}

/**
 * Three rows: the calls (with what each returned, like LeetCode's output), the
 * map's keys, and the linked list from head to tail. List items are absolutely
 * placed by slot and keyed by key, so a node slides out, along and back in.
 */
export function LruStage({ view }: { view: LruView }) {
  const { capacity, tape, current, map, probe, list, loose, states, notes } = view;
  // head, one node more than capacity (mid-put, before eviction), tail
  const slots = capacity + 3;

  const items: Item[] = [
    { id: 'head', sentinel: true, text: 'head', slot: 0, row: 0, linked: true },
    { id: 'tail', sentinel: true, text: 'tail', slot: list.length + 1, row: 0, linked: false },
    ...list.map((n, i): Item => ({ id: `n${n.key}`, sentinel: false, text: String(n.key), value: n.value, slot: i + 1, row: 0, linked: true })),
    ...(loose
      ? [{ id: `n${loose.key}`, sentinel: false, text: String(loose.key), value: loose.value, slot: loose.at, row: 1 as const, linked: false }]
      : []),
  ];
  // A stable DOM order, so moving a node never re-inserts it and cuts its slide short.
  items.sort((a, b) => a.id.localeCompare(b.id));

  const running = tape[current];
  const aria =
    `${running ? `Call ${current + 1} of ${tape.length}: ${running.label}.` : `All ${tape.length} calls done.`} ` +
    `Map keys: ${map.length ? map.join(', ') : 'none'}. ` +
    `List from most to least recent: ${list.length ? list.map((n) => `${n.key} = ${n.value}`).join(', ') : 'empty'}.` +
    (loose ? ` Node ${loose.key} is out of the list${notes[`n${loose.key}`] ? ` (${notes[`n${loose.key}`]})` : ''}.` : '');

  return (
    <div className="lru-stage" role="img" aria-label={aria}>
      <ol className="lru-tape" aria-hidden="true">
        {tape.map((t, i) => (
          <li key={i} className={`lru-call ${i < current ? 'is-done' : i === current ? 'is-now' : 'is-next'}`}>
            <code>{t.label}</code>
            <span className={`lru-out${t.out === '-1' ? ' is-miss' : ''}`}>{i <= current ? (t.out ?? '…') : ''}</span>
          </li>
        ))}
      </ol>

      <div className="lru-row" aria-hidden="true">
        <span className="lru-label">
          map <span className="lru-count">{map.length}/{capacity}</span>
        </span>
        <ul className="lru-map" style={{ '--cols': capacity + 2 } as CSSProperties}>
          {map.map((k) => (
            <li key={k} className={`lru-mkey state-${states[`m${k}`] ?? 'default'}`}>
              <span className="mono">{k}</span>
              <span className="lru-ptr">
                →<span className="lru-ptr-word"> node</span>
              </span>
            </li>
          ))}
          {map.length === 0 && probe === undefined && <li className="lru-map-empty">empty</li>}
          {probe !== undefined && (
            <li key={`probe-${probe}`} className={`lru-mkey is-probe state-${states[`m${probe}`] ?? 'default'}`}>
              <span className="mono">{probe}</span>
              <span className="lru-ptr">
                ✗<span className="lru-ptr-word"> missing</span>
              </span>
            </li>
          )}
        </ul>
      </div>

      <div className="lru-row lru-row--list" aria-hidden="true">
        <span className="lru-label">list</span>
        <div className="lru-list" style={{ '--slots': slots } as CSSProperties}>
          <div className="lru-track">
            {items.map((it) => {
              const state: CellState = states[it.id] ?? 'default';
              const mark = STATE_MARK[state as keyof typeof STATE_MARK];
              const note = notes[it.id];
              return (
                <div
                  key={it.id}
                  className={`lru-item state-${state}${it.sentinel ? ' is-sentinel' : ''}${it.row ? ' is-loose' : ''}${it.linked ? ' is-linked' : ''}`}
                  style={{ '--x': it.slot, '--y': it.row } as CSSProperties}
                >
                  <div className="lru-box">
                    {mark && <span className="array-mark">{mark}</span>}
                    <span className="lru-key">{it.text}</span>
                    {it.value !== undefined && <span className="lru-val">
                        <span className="lru-val-word">val </span>
                        {it.value}
                      </span>}
                  </div>
                  {note && <span className="lru-note">{note}</span>}
                </div>
              );
            })}
          </div>
          <div className="lru-ends">
            <span>← most recent</span>
            <span>least recent, evicted first →</span>
          </div>
        </div>
      </div>
    </div>
  );
}
