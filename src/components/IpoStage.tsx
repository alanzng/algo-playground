import type { CSSProperties } from 'react';
import type { CellState, IpoView } from '../core/types';
import { HeapTrees } from './HeapTrees';
import { STATE_MARK } from './Legend';

const name = (id: number) => `P${id}`;

/**
 * Every project's capital and profit; the capital line, with w filling it
 * and a dot per project at the capital it needs; locked and ready as trees;
 * and the projects finished so far, one slot per round.
 */
export function IpoStage({ view }: { view: IpoView }) {
  const { k, capital, profits, w, scale, round, locked, ready, loose, done, gain, states, notes, rows, stackRows } = view;
  const n = capital.length;
  const stateOf = (id: number): CellState => states[`n${id}`] ?? 'default';
  const slots = Math.min(k, n);

  // Projects that need the same capital stack their dots.
  const seen = new Map<number, number>();
  const dots = capital.map((c, id) => {
    const level = seen.get(c) ?? 0;
    seen.set(c, level + 1);
    return { id, c, level };
  });
  const levels = Math.max(1, ...seen.values());

  const aria =
    `Capital w = ${w}${gain ? `, just up ${gain}` : ''}. ` +
    `Projects: ${capital.map((c, id) => `${name(id)} needs ${c}, earns ${profits[id]}`).join('; ')}. ` +
    `locked, by capital: ${locked.map(name).join(', ') || 'empty'}. ` +
    `ready, by profit: ${ready.map(name).join(', ') || 'empty'}. ` +
    (loose !== undefined ? `${name(loose)} is in hand. ` : '') +
    `Finished ${done.length} of ${k}${done.length ? `: ${done.map(name).join(', ')}` : ''}.`;

  return (
    <div className="cache-stage" role="img" aria-label={aria}>
      <div className="cache-row" aria-hidden="true">
        <span className="cache-label">projects</span>
        <div className="ipo-table" style={{ '--cols': n } as CSSProperties}>
          <span className="ipo-head" />
          {capital.map((_, id) => (
            <span key={`h${id}`} className="ipo-head">
              {name(id)}
            </span>
          ))}
          <span className="ipo-rowname">capital</span>
          {capital.map((c, id) => (
            <span key={`c${id}`} className={`ipo-cell tcell state-${stateOf(id)}`}>
              {c}
            </span>
          ))}
          <span className="ipo-rowname">profit</span>
          {profits.map((p, id) => (
            <span key={`p${id}`} className={`ipo-cell tcell state-${stateOf(id)}`}>
              +{p}
            </span>
          ))}
        </div>
      </div>

      <div className="cache-row" aria-hidden="true">
        <span className="cache-label">
          w <span className="cache-hint">capital</span>
        </span>
        <div className="ipo-line-area">
          <div className="ipo-line" style={{ '--scale': scale, '--w': w, '--levels': levels } as CSSProperties}>
            <span className="ipo-w">
              w = {w}
              {gain !== undefined && <span className="ipo-gain">+{gain}</span>}
            </span>
            <div className="ipo-track">
              <div className="ipo-fill" />
            </div>
            {dots.map((d) => (
              <span
                key={d.id}
                className={`ipo-dot${d.c <= w ? ' is-reachable' : ''}${done.includes(d.id) ? ' is-done' : ''}`}
                style={{ '--c': d.c, '--level': d.level } as CSSProperties}
              />
            ))}
            <span className="ipo-end ipo-end--start">0</span>
            <span className="ipo-end ipo-end--stop">{scale}</span>
          </div>
        </div>
      </div>

      <HeapTrees
        left={{
          name: 'locked',
          kind: 'min-heap',
          hint: 'by capital',
          items: locked.map((id) => ({ id, value: capital[id], sub: name(id) })),
        }}
        right={{
          name: 'ready',
          kind: 'max-heap',
          hint: 'by profit',
          items: ready.map((id) => ({ id, value: profits[id], label: `+${profits[id]}`, sub: name(id) })),
        }}
        loose={loose === undefined ? undefined : { id: loose, value: capital[loose], label: `${capital[loose]}`, sub: name(loose) }}
        states={states}
        notes={notes}
        rows={rows}
        stackRows={{ left: stackRows.locked, right: stackRows.ready }}
      />

      <div className="cache-row" aria-hidden="true">
        <span className="cache-label">
          done{' '}
          <span className="cache-count">
            {done.length}/{k}
          </span>
        </span>
        <ul className="wm-chips">
          {Array.from({ length: slots }, (_, j) => {
            const id = done[j];
            const state: CellState = id === undefined ? 'default' : stateOf(id);
            const mark = STATE_MARK[state as keyof typeof STATE_MARK];
            return (
              <li key={j} className={`wm-res ipo-done cache-node state-${state}${id === undefined ? ' is-empty' : ''}`}>
                <div className="cache-box">
                  {mark && <span className="array-mark">{mark}</span>}
                  {id !== undefined && (
                    <>
                      <span className="heap-num">+{profits[id]}</span>
                      <span className="heap-num-sub">{name(id)}</span>
                    </>
                  )}
                  {id === undefined && j === round - 1 && <span className="heap-num-sub">round {round}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
