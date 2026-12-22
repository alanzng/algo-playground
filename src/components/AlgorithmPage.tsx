import { useEffect, useMemo, useRef, useState } from 'react';
import type { Algorithm, Step } from '../core/types';
import { useStepPlayer } from '../core/useStepPlayer';
import { useMediaQuery } from '../core/useMediaQuery';
import { codeFor } from '../core/code';
import { ArrayStage } from './ArrayStage';
import { GridStage } from './GridStage';
import { TableStage } from './TableStage';
import { SlotsStage } from './SlotsStage';
import { DoorsStage } from './DoorsStage';
import { BloomStage } from './BloomStage';
import { StorageStage } from './StorageStage';
import { LruStage } from './LruStage';
import { LfuStage } from './LfuStage';
import { MedianStage } from './MedianStage';
import { WindowMedianStage } from './WindowMedianStage';
import { IpoStage } from './IpoStage';
import { CodePanel } from './CodePanel';
import { Controls } from './Controls';
import { InputForm } from './InputForm';
import { Legend, usedStates } from './Legend';
import { SHORTCUT_LABEL } from './CommandPalette';

const defaultsOf = (algo: Algorithm) => Object.fromEntries(algo.fields.map((f) => [f.key, f.defaultValue]));

export function AlgorithmPage({ algo }: { algo: Algorithm }) {
  // The page is keyed by algo.id in App, so state starts fresh per algorithm.
  const [raw, setRaw] = useState<Record<string, string>>(() => defaultsOf(algo));
  // On phones, lead with the visualization: reading material starts folded.
  const wide = useMediaQuery('(min-width: 900px)');
  // With the code beside the stage, lead with the stage: the idea moves to the
  // top of the side column and the input form below the workspace.
  const roomy = useMediaQuery('(min-width: 1101px)');
  // Say what a preset click did, like the form does after Run.
  const [presetStatus, setPresetStatus] = useState('');
  const statusTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(statusTimer.current), []);

  const steps: Step[] = useMemo(() => algo.run(algo.parse(raw)), [algo, raw]);
  const player = useStepPlayer(steps.length, steps);
  const step = steps[Math.min(player.index, steps.length - 1)];

  // Reserve room for the most pointers that ever share a cell in this run,
  // so the stage never changes height while stepping.
  const pointerRows = useMemo(() => {
    let max = 1;
    for (const s of steps) {
      if (s.view.kind !== 'array') continue;
      const perIndex = new Map<number, number>();
      for (const p of s.view.pointers) perIndex.set(p.index, (perIndex.get(p.index) ?? 0) + 1);
      max = Math.max(max, ...perIndex.values());
    }
    return max;
  }, [steps]);

  const legendKeys = useMemo(() => usedStates(steps), [steps]);
  const codeLine = codeFor(algo, step)[step.line - 1]?.trim();

  const idea = (
    <details className="disclosure idea" open={wide} key={`idea-${wide}`}>
      <summary>The idea</summary>
      <ul>
        {algo.idea.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </details>
  );
  const input = (
    <details className="disclosure try-input" open={wide} key={`input-${wide}`}>
      <summary>Try your own input</summary>
      <InputForm algo={algo} values={raw} onApply={setRaw} onReset={() => setRaw(defaultsOf(algo))} />
    </details>
  );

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

      {algo.presets && (
        <div className="presets" role="group" aria-label="Real-world examples">
          {algo.presets.map((preset) => {
            const values = { ...defaultsOf(algo), ...preset.values };
            const current = algo.fields.every((f) => raw[f.key] === values[f.key]);
            return (
              <button
                key={preset.label}
                type="button"
                className="preset"
                aria-pressed={current}
                onClick={() => {
                  setRaw(values);
                  setPresetStatus(`${preset.label}: back at step 1.`);
                  window.clearTimeout(statusTimer.current);
                  statusTimer.current = window.setTimeout(() => setPresetStatus(''), 4000);
                }}
              >
                {preset.label}
              </button>
            );
          })}
          <p className="sr-only" role="status">
            {presetStatus}
          </p>
        </div>
      )}

      {!roomy && idea}
      {!roomy && input}

      <div className="workspace">
        <section className="panel stage-panel" aria-label="Visualization">
          <div className="stage">
            {step.view.kind === 'array' ? (
              <ArrayStage view={step.view} pointerRows={pointerRows} />
            ) : step.view.kind === 'grid' ? (
              <GridStage view={step.view} />
            ) : step.view.kind === 'table' ? (
              <TableStage view={step.view} />
            ) : step.view.kind === 'slots' ? (
              <SlotsStage view={step.view} />
            ) : step.view.kind === 'doors' ? (
              <DoorsStage view={step.view} />
            ) : step.view.kind === 'bloom' ? (
              <BloomStage view={step.view} />
            ) : step.view.kind === 'storage' ? (
              <StorageStage view={step.view} />
            ) : step.view.kind === 'lru' ? (
              <LruStage view={step.view} />
            ) : step.view.kind === 'lfu' ? (
              <LfuStage view={step.view} />
            ) : step.view.kind === 'median' ? (
              <MedianStage view={step.view} />
            ) : step.view.kind === 'window-median' ? (
              <WindowMedianStage view={step.view} />
            ) : (
              <IpoStage view={step.view} />
            )}
          </div>

          {/* Shown only when the code panel is not beside the stage. */}
          <p className="now-line" aria-hidden="true">
            <span className="now-line-no">{step.line}</span>
            <code>{codeLine}</code>
          </p>

          {/* Read aloud only when stepping by hand: during playback it would talk over itself. */}
          <p className="caption" aria-live={player.playing ? 'off' : 'polite'}>
            {step.caption}
          </p>
          <Controls player={player} total={steps.length} />
          <Legend keys={legendKeys} overrides={algo.legend} />
        </section>

        <div className="side">
          {roomy && idea}
          <CodePanel code={codeFor(algo, step)} line={step.line} tabs={algo.codeTabs} tab={step.tab ?? 0} />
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

      {roomy && input}

      <p className="kbd-hint">
        Keyboard: <kbd>←</kbd> <kbd>→</kbd> step · <kbd>Space</kbd> play/pause · <kbd>Home</kbd> <kbd>End</kbd> jump ·{' '}
        <kbd>{SHORTCUT_LABEL}</kbd> or <kbd>/</kbd> search problems
      </p>
    </article>
  );
}
