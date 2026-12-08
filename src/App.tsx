import { useEffect, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { algorithms, categories, findAlgorithm } from './algorithms';
import { AlgorithmPage } from './components/AlgorithmPage';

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

export function App() {
  const route = useRoute();
  const algo = findAlgorithm(route);
  // Phones: the algorithm list folds behind a menu button so the visualization comes first.
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [route]);

  useEffect(() => {
    document.title = algo ? `${algo.name} · Algo Playground` : 'Algo Playground';
  }, [algo]);

  return (
    <div className="layout">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <a href="#/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            {'{ }'}
          </span>
          Algo Playground
        </a>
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
      </aside>

      <main id="main" tabIndex={-1}>
        {algo ? <AlgorithmPage key={algo.id} algo={algo} /> : <Home />}
      </main>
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
