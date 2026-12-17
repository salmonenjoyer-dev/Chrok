import type { HTMLAttributes } from 'react';
import { Icon } from '../../../components/Icon';
import { FORECAST_STEPS, forecastLabel } from '../../../lib/floodRisk';
import { nearestShelter, spots } from '../../../services/floodData';
import type { Ref } from '../../../types';
import { useView } from '../ViewContext';
import { PlaceRow } from './PlaceRow';

interface ClearancePanelProps {
  onSelectStep: (step: number) => void;
  onOpenDestination: () => void;
  onOpenPick: (ref: Ref) => void;
  dragProps: HTMLAttributes<HTMLElement>;
}

const QUICK_PICKS: Ref[] = [nearestShelter(), { kind: 'p', i: 1 }, { kind: 'p', i: 2 }];

/** Forecast pill and the Where-to card with one-tap suggestions. */
export function ClearancePanel({ onSelectStep, onOpenDestination, onOpenPick, dragProps }: ClearancePanelProps) {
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

      <section className="route-card whereto-card" data-tour="route" {...dragProps}>
        <button className="whereto-btn" type="button" onClick={onOpenDestination}>
          <Icon name="search" />
          <span>{copy.whereGoing}</span>
        </button>
        <p className="whereto-hint">{copy.whereHint}</p>
        <div className="whereto-picks" role="group" aria-label={copy.picksSuggestions}>
          <div className="sec">{copy.picksSuggestions}</div>
          <div className="list">
            {QUICK_PICKS.map((ref) => (
              <PlaceRow key={ref.kind + ref.i} target={ref} onOpen={onOpenPick} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
