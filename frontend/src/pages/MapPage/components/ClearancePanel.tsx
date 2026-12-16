import { Icon } from '../../../components/Icon';
import { FORECAST_STEPS, forecastLabel } from '../../../lib/floodRisk';
import { spots } from '../../../services/floodData';
import { useView } from '../ViewContext';

interface ClearancePanelProps {
  onSelectStep: (step: number) => void;
  onOpenDestination: () => void;
}

/** Forecast pill and the Where-to card that opens destination search. */
export function ClearancePanel({ onSelectStep, onOpenDestination }: ClearancePanelProps) {
  const view = useView();
  const { copy, step } = view;
  const sheltersFlooding = spots.filter((spot) => spot.d[2] >= 25).length;

  return (
    <div className="dock">
      <section className="forecast-pill" data-tour="forecast" aria-label={copy.forecastTitle}>
        <div className="fc-seg" role="group" aria-label={copy.forecastTime}>
          {FORECAST_STEPS.map((index) => (
            <button key={index} type="button" aria-pressed={index === step} onClick={() => onSelectStep(index)}>
              {forecastLabel(copy, index)}
            </button>
          ))}
        </div>
        <div className="fc-meta">
          <span className="fc-rain">
            <Icon name="cloud" />
            {copy.rainShort}
          </span>
          <span className="fc-note">
            <Icon name="trend" />
            {copy.streetsFlood(sheltersFlooding)}
          </span>
        </div>
      </section>

      <section className="route-card whereto-card" data-tour="route">
        <button className="whereto-btn" type="button" onClick={onOpenDestination}>
          <Icon name="search" />
          <span>{copy.whereGoing}</span>
        </button>
        <p className="whereto-hint">{copy.whereHint}</p>
      </section>
    </div>
  );
}
