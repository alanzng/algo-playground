import { ChevronFirst, ChevronLast, Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react';
import { SPEEDS, type StepPlayer } from '../core/useStepPlayer';

export function Controls({ player, total }: { player: StepPlayer; total: number }) {
  const { index, playing, atEnd } = player;
  return (
    <div className="controls">
      <div className="controls-row">
        <button className="btn icon" onClick={player.first} disabled={index === 0} aria-label="First step (Home)" title="First step (Home)">
          <ChevronFirst size={20} aria-hidden="true" />
        </button>
        <button className="btn icon" onClick={player.prev} disabled={index === 0} aria-label="Previous step (←)" title="Previous step (←)">
          <StepBack size={20} aria-hidden="true" />
        </button>
        <button className="btn primary" onClick={player.toggle} aria-label={playing ? 'Pause (Space)' : atEnd ? 'Replay (Space)' : 'Play (Space)'}>
          {playing ? <Pause size={20} aria-hidden="true" /> : atEnd ? <RotateCcw size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
          <span>{playing ? 'Pause' : atEnd ? 'Replay' : 'Play'}</span>
        </button>
        <button className="btn icon" onClick={player.next} disabled={atEnd} aria-label="Next step (→)" title="Next step (→)">
          <StepForward size={20} aria-hidden="true" />
        </button>
        <button className="btn icon" onClick={player.end} disabled={atEnd} aria-label="Last step (End)" title="Last step (End)">
          <ChevronLast size={20} aria-hidden="true" />
        </button>

        <label className="speed">
          <span>Speed</span>
          <select value={player.speed} onChange={(e) => player.setSpeed(Number(e.target.value))}>
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="scrubber">
        <input
          type="range"
          min={0}
          max={Math.max(0, total - 1)}
          value={index}
          onChange={(e) => player.seek(Number(e.target.value))}
          aria-label="Step"
          aria-valuetext={`Step ${index + 1} of ${total}`}
        />
        <span className="step-count">
          Step <strong>{index + 1}</strong> / {total}
        </span>
      </div>
    </div>
  );
}
