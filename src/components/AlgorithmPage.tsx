import { useMemo, useState } from 'react';
import type { Algorithm, Step } from '../core/types';
import { useStepPlayer } from '../core/useStepPlayer';
import { ArrayStage } from './ArrayStage';
import { GridStage } from './GridStage';
import { CodePanel } from './CodePanel';
import { Controls } from './Controls';
import { InputForm } from './InputForm';
import { Legend } from './Legend';

const defaultsOf = (algo: Algorithm) => Object.fromEntries(algo.fields.map((f) => [f.key, f.defaultValue]));

export function AlgorithmPage({ algo }: { algo: Algorithm }) {
  // The page is keyed by algo.id in App, so state starts fresh per algorithm.
  const [raw, setRaw] = useState<Record<string, string>>(() => defaultsOf(algo));

  const steps: Step[] = useMemo(() => algo.run(algo.parse(raw)), [algo, raw]);
  const player = useStepPlayer(steps.length, steps);
  const step = steps[Math.min(player.index, steps.length - 1)];

  return (
    <article className="algo">
      <header className="algo-header">
        <div className="chips">
          <span className="chip">{algo.category}</span>
          <span className={`chip chip--${algo.difficulty.toLowerCase()}`}>{algo.difficulty}</span>
          <span className="chip mono" title="Time complexity">
            Time {algo.complexity.time}
          </span>
          <span className="chip mono" title="Extra space">
            Space {algo.complexity.space}
          </span>
        </div>
        <h1>{algo.name}</h1>
        <p className="summary">{algo.summary}</p>
      </header>

      <details className="idea" open>
        <summary>The idea</summary>
        <ul>
          {algo.idea.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </details>

      <InputForm algo={algo} values={raw} onApply={setRaw} onReset={() => setRaw(defaultsOf(algo))} />

      <div className="workspace">
        <section className="panel stage-panel" aria-label="Visualization">
          <div className="stage">{step.view.kind === 'array' ? <ArrayStage view={step.view} /> : <GridStage view={step.view} />}</div>
          <p className="caption" aria-live="polite">
            {step.caption}
          </p>
          <Controls player={player} total={steps.length} />
          <Legend kind={step.view.kind} />
        </section>

        <div className="side">
          <CodePanel code={algo.code} line={step.line} />
          <section className="panel vars-panel" aria-label="Variables">
            <h2 className="panel-title">Variables</h2>
            {Object.keys(step.vars).length === 0 ? (
              <p className="muted">Nothing to track yet.</p>
            ) : (
              <dl className="vars">
                {Object.entries(step.vars).map(([k, v]) => (
                  <div key={k} className="var">
                    <dt>{k}</dt>
                    <dd>{String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        </div>
      </div>

      <p className="kbd-hint">
        Keyboard: <kbd>←</kbd> <kbd>→</kbd> step · <kbd>Space</kbd> play/pause · <kbd>Home</kbd> <kbd>End</kbd> jump
      </p>
    </article>
  );
}
