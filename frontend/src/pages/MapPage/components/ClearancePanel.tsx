import { useEffect, type HTMLAttributes } from 'react';
import { Icon } from '../../../components/Icon';
import { FORECAST_MINUTES, FORECAST_STEPS, forecastLabel } from '../../../lib/floodRisk';
import { nearestShelter, spots } from '../../../services/floodData';
import type { Ref } from '../../../types';
import { useView } from '../ViewContext';
import { PlaceRow } from './PlaceRow';

interface ClearancePanelProps {
  onSelectStep: (step: number) => void;
  onOpenDestination: () => void;
  onOpenPick: (ref: Ref) => void;
  dragProps: HTMLAttributes<HTMLElement>;
  handleProps: HTMLAttributes<HTMLButtonElement>;
  expanded: boolean;
}

const QUICK_PICKS: Ref[] = [nearestShelter(), { kind: 'p', i: 1 }, { kind: 'p', i: 2 }];

/** One explore dock card: forecast, Where-to, and one-tap suggestions. */
export function ClearancePanel({
  onSelectStep,
  onOpenDestination,
  onOpenPick,
  dragProps,
  handleProps,
  expanded,
}: ClearancePanelProps) {
  const view = useView();
  const { copy, step } = view;
  const sheltersFlooding = spots.filter((spot) => spot.d[step] >= 25).length;

  /* The vehicle-row shelter chip is removed by another lane; until merge, keep
     the guide's shelter step pointed at this dock row. */
  useEffect(() => {
    document.querySelectorAll('[data-tour="shelter"]').forEach((element) => {
      if (!element.closest('.dock')) element.removeAttribute('data-tour');
    });
  }, []);

  return (
    <div className="dock">
      <button
        className="handle"
        id="handle"
        type="button"
        aria-label={expanded ? copy.collapse : copy.expand}
        aria-expanded={expanded}
        {...handleProps}
      >
        <span className="handle-bar" aria-hidden="true" />
      </button>

      <section className="forecast-pill" data-tour="forecast" aria-label={copy.forecastTitle} {...dragProps}>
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
            {copy.streetsFlood(sheltersFlooding, FORECAST_MINUTES[step] ?? 0)}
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
            {QUICK_PICKS.map((ref, index) => (
              <PlaceRow
                key={ref.kind + ref.i}
                target={ref}
                nearest={index === 0}
                right={index === 0 ? null : undefined}
                onOpen={onOpenPick}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
