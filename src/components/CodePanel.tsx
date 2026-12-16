import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';

type CodeTab = { label: string; code: string[] };

export function CodePanel({
  code,
  line,
  tabs,
  tab = 0,
}: {
  code: string[];
  line: number;
  tabs?: CodeTab[];
  /** The tab the running line belongs to. */
  tab?: number;
}) {
  const activeRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [viewed, setViewed] = useState(tab);
  const [lastTab, setLastTab] = useState(tab);
  // The viewed tab follows the step's tab whenever that changes; a click can still look at the other one.
  if (tab !== lastTab) {
    setLastTab(tab);
    setViewed(tab);
  }
  const viewedIdx = tabs ? Math.min(viewed, tabs.length - 1) : 0;
  const shown = tabs ? tabs[viewedIdx].code : code;
  const runningTab = tabs ? tabs[Math.min(tab, tabs.length - 1)] : undefined;
  const runningCode = runningTab ? runningTab.code : code;
  const highlight = !tabs || viewedIdx === tab ? line : 0;

  // Keep the running line in view without scrolling the whole page.
  useEffect(() => {
    const el = activeRef.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const top = el.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2;
    }
  }, [highlight, viewedIdx]);

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (!tabs) return;
    const last = tabs.length - 1;
    const to =
      e.key === 'ArrowRight' ? (i + 1) % tabs.length
      : e.key === 'ArrowLeft' ? (i + last) % tabs.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1;
    if (to < 0) return;
    // Keep the page's step shortcuts (arrows, Home/End) from also firing.
    e.preventDefault();
    e.stopPropagation();
    setViewed(to);
    tabRefs.current[to]?.focus();
  };

  return (
    <section className="panel code-panel" aria-label="Code">
      <h2 className="panel-title">Code (Python)</h2>
      {tabs && (
        <div className="code-tabs" role="tablist" aria-label="Code tabs">
          {tabs.map((t, i) => (
            <button
              key={t.label}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`code-tab-${i}`}
              aria-selected={i === viewedIdx}
              aria-controls="code-tabpanel"
              tabIndex={i === viewedIdx ? 0 : -1}
              className="code-tab"
              onClick={() => setViewed(i)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      <pre
        className="code"
        aria-describedby="code-current"
        {...(tabs ? { id: 'code-tabpanel', role: 'tabpanel', 'aria-labelledby': `code-tab-${viewedIdx}` } : {})}
      >
        {shown.map((text, i) => {
          const active = i + 1 === highlight;
          return (
            <div key={i} ref={active ? activeRef : undefined} className={`code-line${active ? ' is-active' : ''}`}>
              <span className="code-no" aria-hidden="true">
                {i + 1}
              </span>
              {/* --indent: a wrapped line continues under its own indentation, plus a hanging step */}
              <code style={{ '--indent': `${text.length - text.trimStart().length}ch` } as CSSProperties}>{text || ' '}</code>
            </div>
          );
        })}
      </pre>
      <p id="code-current" className="sr-only">
        Running line {line}{runningTab ? ` of ${runningTab.label}` : ''}: {runningCode[line - 1]?.trim()}
      </p>
    </section>
  );
}
