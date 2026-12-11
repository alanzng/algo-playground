import type { CellState, Costs, LsmEntry, LsmFile, StorageView, SummaryRow } from '../core/types';
import { BTREE_MAX_KEYS } from '../algorithms/btreeModel';
import { MEMTABLE_SIZE } from '../algorithms/lsmModel';

/** Entry slots per disk page (file page p holds entries 3p..3p+2). */
const PAGE = 3;
/** A flushed memtable is the biggest L0 file. */
const L0_PAGES = Math.ceil(MEMTABLE_SIZE / PAGE);

/** Text shown under a node or file when the step gives it no note, so no state relies on colour alone. */
const MARK: Partial<Record<CellState, string>> = {
  active: 'written',
  compare: 'read',
  found: 'found',
  window: 'in memory',
  dim: 'skipped',
};

const space = (c: Costs) => (c.liveOnDisk > 0 ? `${(c.slotsOnDisk / c.liveOnDisk).toFixed(1)}×` : '—');

/** The longest summary rows the run could show, drawn invisibly so the counters reserve their height. */
const GHOST_ROWS: SummaryRow[] = ['Write amplification', 'Pages read per get', 'Pages per scan', 'Space amplification'].map(
  (metric) => ({ metric, btree: '00.0×', lsm: '00.0×', winner: 'tie' }),
);

type States = StorageView['states'];
type Notes = StorageView['notes'];

/**
 * A B+ tree (left, or on top when narrow) and a leveled LSM-tree after the same
 * operations, with each side's page I/O underneath. Every row is drawn twice in
 * one grid cell: an invisible copy at the run's largest size sets the height, so
 * the stage never grows or shrinks while stepping.
 */
export function StorageStage({ view }: { view: StorageView }) {
  const { focus, op, btree, memtable, l0, l1, states, notes, counters, summary, reserve } = view;
  const hit = /^get (\d+)$/.exec(op ?? '');
  const hitKey = hit ? Number(hit[1]) : undefined;
  const headline = op ?? (summary ? 'final comparison' : 'both start empty');
  const side = (s: 'btree' | 'lsm') => (focus === 'both' ? '' : focus === s ? ' is-now' : ' is-idle');

  const counterText = (name: string, c: Costs) =>
    `${name}: ${c.pagesWritten} pages written, ${c.pagesRead} read, space ${space(c) === '—' ? 'not measured yet' : space(c)}.`;
  const aria = summary
    ? `Final comparison, lower is better. ` +
      (summary.length === 0
        ? 'Nothing to compare.'
        : summary
            .map((r) => `${r.metric}: B-tree ${r.btree}, LSM-tree ${r.lsm}, ${r.winner === 'tie' ? 'a tie' : `${r.winner === 'btree' ? 'B-tree' : 'LSM-tree'} lower`}.`)
            .join(' '))
    : `${headline}${focus === 'btree' ? ', on the B-tree' : focus === 'lsm' ? ', on the LSM-tree' : ''}. ` +
      `B-tree: ${btree.length} level${btree.length === 1 ? '' : 's'}. ` +
      `LSM-tree: memtable ${memtable.length} of ${MEMTABLE_SIZE}, ${l0.length} L0 file${l0.length === 1 ? '' : 's'}, ${l1.length} L1 file${l1.length === 1 ? '' : 's'}. ` +
      `${counterText('B-tree', counters.btree)} ${counterText('LSM-tree', counters.lsm)}`;

  return (
    <div className="storage-stage" role="img" aria-label={aria}>
      <p className="st-op" aria-hidden="true">
        {headline}
      </p>

      <section className={`st-side st-side--btree${side('btree')}`} aria-hidden="true">
        <SideTitle name="B-tree" now={focus === 'btree'} />
        <div className="bt-levels">
          {Array.from({ length: reserve.btreeLevels }, (_, row) => {
            const d = reserve.btreeLevels - 1 - row; // levels above the leaves; leaves sit on the bottom row
            const level = btree[btree.length - 1 - d] ?? [];
            const leaf = d === 0;
            const ghosts = Math.max(reserve.btreeWidths[d] ?? 0, level.length);
            const name = btree.length - 1 - d === 0 ? (leaf ? 'root (a leaf)' : 'root') : leaf ? 'leaves, linked in order' : 'inner';
            return (
              <div key={row} className={`bt-level${level.length ? '' : ' is-empty'}`}>
                <span className="bt-level-name">{name}</span>
                <div className="st-reserve">
                  <div className="bt-row is-ghost">
                    {Array.from({ length: ghosts }, (_, i) => (
                      <BNode key={i} keys={[]} leaf={leaf} last={i === ghosts - 1} />
                    ))}
                  </div>
                  <div className="bt-row">
                    {level.map((n, i) => (
                      <BNode
                        key={n.id}
                        keys={n.keys}
                        state={states[`b${n.id}`]}
                        note={notes[`b${n.id}`]}
                        leaf={leaf}
                        last={i === level.length - 1}
                        hitKey={hitKey}
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className={`st-side st-side--lsm${side('lsm')}`} aria-hidden="true">
        <SideTitle name="LSM-tree" now={focus === 'lsm'} />
        <div className="ls-level">
          <p className="ls-label">
            memtable <span>in memory, {MEMTABLE_SIZE} slots</span>
          </p>
          <div className="ls-cell">
            <div className={`st-box ls-mem state-${states.mem ?? 'default'}`}>
              {Array.from({ length: Math.max(MEMTABLE_SIZE, memtable.length) }, (_, i) => (
                <Slot key={i} entry={memtable[i]} hit={states.mem === 'found' && memtable[i]?.key === hitKey} />
              ))}
              {states.mem === 'found' && <span className="st-mark">✓</span>}
            </div>
            <span className="st-note">{notes.mem ?? (states.mem === 'window' ? 'checked' : MARK[states.mem ?? 'default']) ?? ''}</span>
          </div>
        </div>
        <FileLevel label="L0" sub="newest first, may overlap" files={l0} reserve={reserve.l0Files} pages={L0_PAGES} states={states} notes={notes} hitKey={hitKey} />
        <FileLevel label="L1" sub="sorted, no overlap" files={l1} reserve={reserve.l1Files} pages={1} states={states} notes={notes} hitKey={hitKey} />
        <p className="ls-key">
          <span className="st-entry is-tomb">†k</span> tombstone (a delete)
          <span className="ls-key-sep"> · </span>
          <span className="st-entry is-stale">k</span> stale: a newer copy exists
        </p>
      </section>

      <div className="st-foot st-reserve" aria-hidden="true">
        <div className={`st-counters${summary ? ' is-ghost' : ''}`}>
          <Counters name="B-tree" c={counters.btree} />
          <Counters name="LSM-tree" c={counters.lsm} />
        </div>
        <Summary rows={GHOST_ROWS} ghost />
        {summary && <Summary rows={summary} ghost={false} />}
      </div>
    </div>
  );
}

function SideTitle({ name, now }: { name: string; now: boolean }) {
  return (
    <p className="st-title">
      {name}
      <span className={`st-now${now ? '' : ' is-off'}`}>now</span>
    </p>
  );
}

function Slot({ entry, hit }: { entry?: LsmEntry; hit?: boolean }) {
  if (!entry) return <span className="st-slot is-empty">·</span>;
  const cls = `st-slot st-entry${entry.tombstone ? ' is-tomb' : ''}${entry.stale ? ' is-stale' : ''}${hit ? ' is-hit' : ''}`;
  return <span className={cls}>{entry.tombstone ? `†${entry.key}` : entry.key}</span>;
}

function BNode({
  keys,
  state,
  note,
  leaf,
  last,
  hitKey,
}: {
  keys: number[];
  state?: CellState;
  note?: string;
  leaf: boolean;
  last: boolean;
  hitKey?: number;
}) {
  const over = keys.length > BTREE_MAX_KEYS;
  const st = state ?? 'default';
  return (
    <div className="bt-cell">
      <div className="bt-node-line">
        <div className={`st-box bt-node state-${st}${over ? ' is-over' : ''}`}>
          {Array.from({ length: Math.max(BTREE_MAX_KEYS, keys.length) }, (_, i) =>
            i < keys.length ? (
              <span
                key={i}
                className={`st-slot${i >= BTREE_MAX_KEYS ? ' is-overflow' : ''}${st === 'found' && keys[i] === hitKey ? ' is-hit' : ''}`}
              >
                {keys[i]}
              </span>
            ) : (
              <span key={i} className="st-slot is-empty">
                ·
              </span>
            ),
          )}
          {st === 'found' && <span className="st-mark">✓</span>}
        </div>
        {leaf && <span className={`bt-link${last ? ' is-last' : ''}`}>→</span>}
      </div>
      <span className="st-note">{note ?? (over ? 'too full' : MARK[st]) ?? ''}</span>
    </div>
  );
}

function FileLevel({
  label,
  sub,
  files,
  reserve,
  pages,
  states,
  notes,
  hitKey,
}: {
  label: string;
  sub: string;
  files: LsmFile[];
  reserve: number;
  pages: number;
  states: States;
  notes: Notes;
  hitKey?: number;
}) {
  const ghosts = Math.max(reserve, files.length);
  return (
    <div className="ls-level">
      <p className="ls-label">
        {label} <span>{sub}</span>
      </p>
      <div className="st-reserve">
        <div className="ls-row is-ghost">
          {Array.from({ length: ghosts }, (_, i) => (
            <File key={i} file={{ id: 'f0', entries: [] }} pages={pages} states={{}} notes={{}} />
          ))}
        </div>
        <div className="ls-row">
          {files.length === 0 && reserve > 0 && <span className="ls-none">no files</span>}
          {files.map((f) => (
            <File key={f.id} file={f} pages={1} states={states} notes={notes} hitKey={hitKey} />
          ))}
        </div>
      </div>
    </div>
  );
}

function File({
  file,
  pages,
  states,
  notes,
  hitKey,
}: {
  file: LsmFile;
  /** Draw at least this many pages (the invisible copies use the level's largest file). */
  pages: number;
  states: States;
  notes: Notes;
  hitKey?: number;
}) {
  const n = Math.max(pages, Math.ceil(file.entries.length / PAGE));
  const pageStates = Array.from({ length: n }, (_, p) => states[`${file.id}:${p}`] ?? 'default');
  const st = states[file.id] ?? 'default';
  const fallback = pageStates.includes('found') ? 'found' : pageStates.includes('compare') ? 'read' : MARK[st];
  return (
    <div className="ls-cell">
      <div className={`st-box ls-file state-${st}`}>
        <span className="ls-id">{file.id}</span>
        {pageStates.map((ps, p) => (
          <div key={p} className={`ls-page state-${ps}`}>
            {Array.from({ length: PAGE }, (_, i) => {
              const e = file.entries[p * PAGE + i];
              return <Slot key={i} entry={e} hit={ps === 'found' && e?.key === hitKey} />;
            })}
            {ps === 'found' && <span className="st-mark">✓</span>}
          </div>
        ))}
      </div>
      <span className="st-note">{notes[file.id] ?? fallback ?? ''}</span>
    </div>
  );
}

function Counters({ name, c }: { name: string; c: Costs }) {
  return (
    <div className="st-count">
      <p className="st-count-name">{name}</p>
      <dl>
        <div>
          <dt>pages written</dt>
          <dd>{c.pagesWritten}</dd>
        </div>
        <div>
          <dt>pages read</dt>
          <dd>{c.pagesRead}</dd>
        </div>
        <div>
          <dt>space</dt>
          <dd>{space(c)}</dd>
        </div>
      </dl>
    </div>
  );
}

function Summary({ rows, ghost }: { rows: SummaryRow[]; ghost: boolean }) {
  const badge = (r: SummaryRow, side: 'btree' | 'lsm') =>
    ghost ? (
      <span className="st-win">✓ lower</span>
    ) : r.winner === 'tie' ? (
      <span className="st-tie">tie</span>
    ) : r.winner === side ? (
      <span className="st-win">✓ lower</span>
    ) : null;
  return (
    <table className={`st-summary${ghost ? ' is-ghost' : ''}`}>
      <caption>Lower is better in every row</caption>
      <thead>
        <tr>
          <th scope="col">Metric</th>
          <th scope="col">B-tree</th>
          <th scope="col">LSM-tree</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={3}>Nothing to compare: no writes, gets or scans.</td>
          </tr>
        ) : (
          rows.map((r) => (
            <tr key={r.metric}>
              <th scope="row">{r.metric}</th>
              {(['btree', 'lsm'] as const).map((s) => (
                <td key={s} className={!ghost && r.winner === s ? 'is-win' : undefined}>
                  <span className="st-val">{r[s]}</span> {badge(r, s)}
                </td>
              ))}
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
