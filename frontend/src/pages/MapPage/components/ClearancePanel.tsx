import type { ReactNode } from 'react';
import { Icon } from '../../../components/Icon';
import { distanceMeters } from '../../../lib/geometry';
import { FORECAST_STEPS, VEHICLES, forecastLabel, levelOf } from '../../../lib/floodRisk';
import { spots, shelters } from '../../../services/floodData';
import type { AppState, FloodSpot, LatLng } from '../../../types';
import { useView } from '../ViewContext';

const DEPTH = { safe: 'var(--depth-dry)', watch: 'var(--depth-watch)', avoid: 'var(--depth-flooded)' } as const;

interface ClearancePanelProps {
  state: AppState;
  open: boolean;
  onToggle: () => void;
  onSelectStep: (step: number) => void;
  onStart: () => void;
  onReport: () => void;
  /** Nearby shelters list, revealed with the expanded route card. */
  children?: ReactNode;
}

/** Forecast pill and the collapsed/expandable route card (clearance details). */
export function ClearancePanel({ state, open, onToggle, onSelectStep, onStart, onReport, children }: ClearancePanelProps) {
  const view = useView();
  const { copy, step, maxWater, eta, nameOf, formatMeters } = view;
  const route = state.R;
  const vehicleName = copy.vehicles[state.vehicle] ?? copy.vehicles[0];
  const vehicle = VEHICLES[state.vehicle] ?? VEHICLES[0];
  const clearance = vehicle.clearance;
  const water = route ? maxWater(route, state.sel) : 0;
  const level = levelOf(water);
  const safe = water <= clearance;
  const spare = Math.max(0, clearance - water);
  const over = Math.max(0, water - clearance);
  const scale = Math.max(clearance / 0.8, water) || 1;
  const fillPct = Math.min(100, (water / scale) * 100);
  const markerPct = Math.min(100, (clearance / scale) * 100);
  const minutes = route ? eta(route, state.sel) : 0;
  const km = route ? (state.sel === 'fast' ? route.fk : route.dk).toFixed(1) : '0.0';
  const spareLabel = safe ? copy.toSpare(spare) : copy.overDepth(over);

  /* The dry shelter note names the covered shelter closest to the route end. */
  const end: LatLng = route ? route[state.sel][route[state.sel].length - 1] : [11.5564, 104.9282];
  const nearestShelter = shelters.reduce(
    (best, shelter) => (distanceMeters(end, shelter.p) < distanceMeters(end, best.p) ? shelter : best),
    shelters[0],
  );
  const sheltersFlooding = spots.filter((spot: FloodSpot) => spot.d[2] >= 25).length;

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

      <section
        className={`route-card${open ? ' open' : ''}`}
        id="routeCard"
        data-tour="route"
        aria-label={copy.clearanceTitle(vehicleName)}
      >
        <div
          className="rc-head"
          onClick={(event) => {
            if (!(event.target as HTMLElement).closest('button')) onToggle();
          }}
        >
          <button
            className="rc-toggle"
            type="button"
            aria-expanded={open}
            aria-controls="routeBody"
            aria-label={open ? copy.hideRouteDetails : copy.showRouteDetails}
            onClick={onToggle}
          >
            <span className="rc-main">
              <span className="rc-spare" style={{ color: safe ? 'var(--depth-dry)' : 'var(--depth-flooded)' }}>
                {spareLabel}
              </span>
              <span className="rc-route">
                {minutes} {copy.min} · {km} {copy.km}
              </span>
            </span>
            <span className="rc-chev" aria-hidden="true">
              <Icon name="chevron" />
            </span>
          </button>
          <button className="rc-start" id="startNav" type="button" aria-label={copy.startNavigation} onClick={onStart}>
            <Icon name="nav" />
            {copy.start}
          </button>
        </div>

        <div className="rc-body" id="routeBody" hidden={!open}>
          <h1 className="sr-only">{copy.clearanceTitle(vehicleName)}</h1>

          <div className={`meter-card${safe ? '' : ' unsafe'}`}>
            <div className="meter" role="img" aria-label={copy.meterLabel(water, clearance, safe)}>
              <div className="meter-fill" style={{ width: `${fillPct}%`, background: DEPTH[level] }} />
              <div className="meter-mark" style={{ left: `${markerPct}%` }} />
            </div>
            <div className="meter-sub">
              <b className="water-val">{water} cm</b> {copy.waterWord} · <b>{clearance} cm</b>{' '}
              {copy.clearanceTitle(vehicleName)}
            </div>
          </div>

          <div className="clr-info">
            <div className="clr-headline">
              <div className="clr-route">
                {copy.routeVia} · <b>{minutes} {copy.min}</b> · <b>{km} {copy.km}</b>
              </div>
              <span className={`clr-status ${safe ? 'safe' : 'unsafe'}`}>
                <Icon name={safe ? 'check' : 'warn'} />
                {safe ? copy.safeToPass : copy.unsafeToPass}
              </span>
            </div>
            <div className="clr-fine">
              <div className="clr-dry">
                <Icon name="umbrella" />
                <span>
                  {copy.dryShelter(nameOf(nearestShelter), formatMeters(distanceMeters(end, nearestShelter.p)).replace(' ', ''))}
                </span>
              </div>
              <span className="demo-tag">{copy.demoData}</span>
            </div>
          </div>

          <div className="actions">
            <button className="btn-soft" id="reportFlood" type="button" onClick={onReport}>
              <Icon name="warn" />
              {copy.reportFlood}
            </button>
          </div>

          {children}
        </div>
      </section>
    </div>
  );
}
