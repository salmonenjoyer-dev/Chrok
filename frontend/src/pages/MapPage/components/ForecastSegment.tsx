import { FORECAST_STEPS, forecastLabel } from '../../../lib/floodRisk';
import { useView } from '../ViewContext';

/** Forecast time selector (Now, +15, +30, +60 min) used inside detail panels. */
export function ForecastSegment({ onSelect }: { onSelect: (step: number) => void }) {
  const { copy, step } = useView();
  return (
    <div className="seg" role="group" aria-label={copy.forecastTime}>
      <span className="lab">{copy.leave}</span>
      {FORECAST_STEPS.map((i) => (
        <button key={i} type="button" aria-pressed={i === step} onClick={() => onSelect(i)}>
          {forecastLabel(copy, i)}
        </button>
      ))}
    </div>
  );
}
