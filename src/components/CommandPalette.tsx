import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import type { Algorithm } from '../core/types';
import { searchAlgorithms } from '../core/search';

interface Props {
  open: boolean;
  onClose: () => void;
  algorithms: Algorithm[];
  currentId?: string;
}

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const SHORTCUT_LABEL = isMac ? '⌘K' : 'Ctrl K';

/**
 * Jump to any problem by typing. A native modal <dialog> gives focus
 * trapping, Esc to close and an inert page behind it.
 */
export function CommandPalette({ open, onClose, algorithms, currentId }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listId = useId();

  const results = useMemo(() => searchAlgorithms(query, algorithms), [query, algorithms]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active, results]);

  // Clear on close, not on open: a fast typist reopening would otherwise type into the old query.
  const close = () => {
    setQuery('');
    setActive(0);
    onClose();
  };

  const go = (algo: Algorithm | undefined) => {
    if (!algo) return;
    close();
    window.location.hash = `#/${algo.id}`;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const last = results.length - 1;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i >= last ? 0 : i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? last : i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(results[active]);
    }
  };

  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <dialog
      ref={dialogRef}
      className="palette"
      aria-label="Search problems"
      onClose={close}
      // A click on the backdrop lands on the <dialog> itself.
      onClick={(e) => e.target === dialogRef.current && close()}
    >
      <div className="palette-search">
        <Search size={18} aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results.length ? optionId(active) : undefined}
          aria-autocomplete="list"
          aria-label="Search problems"
          placeholder="Search problems…"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        <kbd className="palette-esc">Esc</kbd>
      </div>

      {results.length > 0 ? (
        <ul ref={listRef} id={listId} role="listbox" aria-label="Problems" className="palette-list">
          {results.map((a, i) => (
            <li
              key={a.id}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              className="palette-item"
              onMouseMove={() => setActive(i)}
              onClick={() => go(a)}
            >
              <span className="palette-name">
                {a.name}
                {a.id === currentId && <span className="palette-current">Current</span>}
              </span>
              <span className="palette-meta">
                {a.category} · {a.difficulty}
              </span>
              <CornerDownLeft className="palette-enter" size={16} aria-hidden="true" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="palette-empty" role="status">
          No problem matches “{query.trim()}”.
        </p>
      )}

      <p className="palette-hint" aria-hidden="true">
        <kbd>↑</kbd> <kbd>↓</kbd> to move · <kbd>Enter</kbd> to open · <kbd>Esc</kbd> to close
      </p>
    </dialog>
  );
}
