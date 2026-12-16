import type { CSSProperties } from 'react';
import type { CellState, LruView } from '../core/types';
import { STATE_MARK } from './Legend';
import { CacheMap, CallTape } from './CacheParts';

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
    <div className="cache-stage" role="img" aria-label={aria}>
      <CallTape tape={tape} current={current} />
      <CacheMap entries={map.map((key) => ({ key, ptr: 'node' }))} probe={probe} states={states} capacity={capacity} />

      <div className="cache-row cache-row--list" aria-hidden="true">
        <span className="cache-label">list</span>
        <div className="lru-list" style={{ '--slots': slots } as CSSProperties}>
          <div className="lru-track">
            {items.map((it) => {
              const state: CellState = states[it.id] ?? 'default';
              const mark = STATE_MARK[state as keyof typeof STATE_MARK];
              const note = notes[it.id];
              return (
                <div
                  key={it.id}
                  className={`lru-item cache-node state-${state}${it.sentinel ? ' is-sentinel' : ''}${it.row ? ' is-loose' : ''}${it.linked ? ' is-linked' : ''}`}
                  style={{ '--x': it.slot, '--y': it.row } as CSSProperties}
                >
                  <div className="cache-box">
                    {mark && <span className="array-mark">{mark}</span>}
                    <span className="cache-key">{it.text}</span>
                    {it.value !== undefined && <span className="cache-val">
                        <span className="cache-val-word">val </span>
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
