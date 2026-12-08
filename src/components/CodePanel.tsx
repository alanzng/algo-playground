import { useEffect, useRef, type CSSProperties } from 'react';

export function CodePanel({ code, line }: { code: string[]; line: number }) {
  const activeRef = useRef<HTMLDivElement>(null);

  // Keep the running line in view without scrolling the whole page.
  useEffect(() => {
    const el = activeRef.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const top = el.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2;
    }
  }, [line]);

  return (
    <section className="panel code-panel" aria-label="Code">
      <h2 className="panel-title">Code (Python)</h2>
      <pre className="code" aria-describedby="code-current">
        {code.map((text, i) => {
          const active = i + 1 === line;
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
        Running line {line}: {code[line - 1]?.trim()}
      </p>
    </section>
  );
}
