import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Menu, PanelLeftClose, PanelLeftOpen, Pin, Search, X } from 'lucide-react';
import { algorithms, categories, findAlgorithm } from './algorithms';
import { AlgorithmPage } from './components/AlgorithmPage';
import { CommandPalette, SHORTCUT_LABEL, isMac } from './components/CommandPalette';
import { useMediaQuery } from './core/useMediaQuery';

/** Tiny hash router: #/binary-search → that algorithm, anything else → home. */
function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setRoute(read());
      window.scrollTo({ top: 0 });
      document.getElementById('main')?.focus({ preventScroll: true });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/** Desktop: on algorithm pages the sidebar folds to a rail unless pinned open. */
const PIN_KEY = 'algo-playground:sidebar-pinned';
const readPinned = () => {
  try {
    return localStorage.getItem(PIN_KEY) === '1';
  } catch {
    return false;
  }
};

export function App() {
  const route = useRoute();
  const algo = findAlgorithm(route);
  // Phones: the algorithm list folds behind a menu button so the visualization comes first.
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pinned, setPinned] = useState(readPinned);
  // The rail's list slides out on hover, on keyboard focus, or from the rail button.
  const [peek, setPeek] = useState(false);
  const peekTimer = useRef<number | undefined>(undefined);
  const wide = useMediaQuery('(min-width: 901px)');

  useEffect(() => {
    setMenuOpen(false);
    setPeek(false);
  }, [route]);

  useEffect(() => {
    document.title = algo ? `${algo.name} · Algo Playground` : 'Algo Playground';
  }, [algo]);

  useEffect(() => {
    try {
      localStorage.setItem(PIN_KEY, pinned ? '1' : '0');
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  }, [pinned]);

  // ⌘K / Ctrl+K anywhere, or "/" when not typing, opens the problem search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === 'Escape' && peek) {
        setPeek(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [peek]);

  useEffect(() => () => window.clearTimeout(peekTimer.current), []);

  // Home keeps the full list: it is the overview.
  const collapsed = wide && !!algo && !pinned;
  const listHidden = collapsed && !peek;

  const openPeek = (delay = 0) => {
    window.clearTimeout(peekTimer.current);
    if (delay) peekTimer.current = window.setTimeout(() => setPeek(true), delay);
    else setPeek(true);
  };
  const closePeek = () => {
    window.clearTimeout(peekTimer.current);
    peekTimer.current = window.setTimeout(() => setPeek(false), 250);
  };

  const searchButton = (variant: 'rail' | 'panel' | 'bar') => (
    <button
      type="button"
      className={`btn search-btn search-btn--${variant}`}
      onClick={() => setPaletteOpen(true)}
      aria-label={variant === 'panel' ? undefined : `Search problems (${SHORTCUT_LABEL})`}
      aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
      title={variant === 'rail' ? `Search problems (${SHORTCUT_LABEL})` : undefined}
    >
      <Search size={18} aria-hidden="true" />
      {variant === 'panel' && (
        <>
          <span>Search problems</span>
          <kbd>{SHORTCUT_LABEL}</kbd>
        </>
      )}
    </button>
  );

  return (
    <div className={`layout${collapsed ? ' layout--collapsed' : ''}`}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside
        className={`sidebar${collapsed ? ' sidebar--collapsed' : ''}${collapsed && peek ? ' is-peeking' : ''}`}
        onMouseLeave={collapsed ? closePeek : undefined}
        onMouseEnter={collapsed && peek ? () => openPeek() : undefined}
      >
        {collapsed && (
          <div className="rail" onMouseEnter={() => openPeek(150)}>
            <a href="#/" className="rail-brand" aria-label="Algo Playground home" title="Home">
              <span aria-hidden="true">{'{ }'}</span>
            </a>
            {searchButton('rail')}
            <button
              type="button"
              className="btn rail-btn"
              aria-expanded={peek}
              aria-controls="sidebar-panel"
              aria-label="Show algorithm list"
              title="Show algorithm list"
              onClick={() => {
                setPeek((p) => !p);
                // Keyboard users land in the list they asked for.
                window.setTimeout(() => document.querySelector<HTMLElement>('#algo-nav a')?.focus(), 0);
              }}
            >
              <PanelLeftOpen size={18} aria-hidden="true" />
            </button>
          </div>
        )}

        <div
          id="sidebar-panel"
          className="sidebar-panel"
          inert={listHidden || undefined}
          onFocus={collapsed ? () => openPeek() : undefined}
          onBlur={
            collapsed
              ? (e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPeek(false);
                }
              : undefined
          }
        >
          <div className="sidebar-top">
            <a href="#/" className="brand">
              <span className="brand-mark" aria-hidden="true">
                {'{ }'}
              </span>
              <span className="brand-text">Algo Playground</span>
            </a>
            {algo && wide && (
              <button
                type="button"
                className="btn pin-btn"
                aria-pressed={pinned}
                aria-label={pinned ? 'Collapse sidebar' : 'Keep sidebar open'}
                title={pinned ? 'Collapse sidebar' : 'Keep sidebar open'}
                onClick={() => {
                  setPinned((p) => !p);
                  setPeek(false);
                }}
              >
                {pinned ? <PanelLeftClose size={18} aria-hidden="true" /> : <Pin size={18} aria-hidden="true" />}
              </button>
            )}
          </div>
          {wide && searchButton('panel')}
          <div className="bar-actions">
            {!wide && searchButton('bar')}
            <button
              type="button"
              className="btn menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="algo-nav"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              <span>{algo && !menuOpen ? algo.name : 'Algorithms'}</span>
            </button>
          </div>
          <nav id="algo-nav" aria-label="Algorithms" className={menuOpen ? 'is-open' : undefined}>
            {categories.map((cat) => (
              <div key={cat} className="nav-group">
                <h2 className="nav-heading">{cat}</h2>
                <ul>
                  {algorithms
                    .filter((a) => a.category === cat)
                    .map((a) => (
                      <li key={a.id}>
                        <a href={`#/${a.id}`} aria-current={a.id === algo?.id ? 'page' : undefined}>
                          {a.name}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </aside>

      <main id="main" tabIndex={-1}>
        {algo ? <AlgorithmPage key={algo.id} algo={algo} /> : <Home />}
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        algorithms={algorithms}
        currentId={algo?.id}
      />
    </div>
  );
}

function Home() {
  return (
    <div className="home">
      <h1>See interview algorithms run, one line at a time.</h1>
      <p className="lead">
        Pick an algorithm, then step through it at your own pace. Each step highlights the line of code that is running,
        shows the variables, and explains in plain words what just happened and why.
      </p>
      <ul className="cards">
        {algorithms.map((a) => (
          <li key={a.id}>
            <a className="card" href={`#/${a.id}`}>
              <span className="card-meta">
                {a.category} · {a.difficulty} · <span className="mono">{a.complexity.time}</span>
              </span>
              <span className="card-title">{a.name}</span>
              <span className="card-summary">{a.summary}</span>
              <span className="card-cta">
                Step through it <ArrowRight size={16} aria-hidden="true" />
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="muted small">
        Want another algorithm? Each one is a single file in{' '}
        <code>src/algorithms/</code>.
      </p>
    </div>
  );
}
