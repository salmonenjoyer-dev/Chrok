import type { CSSProperties } from 'react';
import { REPLAY_MINUTES } from '../../../lib/floodSim';
import { useLocale } from '../ViewContext';

/** The time slider of the 3 July 2023 replay. */
export function ReplayTime({ step, onStep }: { step: number; onStep: (step: number) => void }) {
  const { copy } = useLocale();
  return (
    <div className="sim-time">
      <input
        type="range"
        className="glass-range"
        min={0}
        max={REPLAY_MINUTES.length - 1}
        step={1}
        value={step}
        aria-label={copy.simSlider}
        aria-valuetext={copy.simTime(REPLAY_MINUTES[step])}
        style={{ '--fill': `${(step / (REPLAY_MINUTES.length - 1)) * 100}%` } as CSSProperties}
        onChange={(event) => onStep(Number(event.target.value))}
      />
    </div>
  );
}
