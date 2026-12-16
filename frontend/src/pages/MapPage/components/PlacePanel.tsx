import { useLayoutEffect } from 'react';
import { Icon } from '../../../components/Icon';
import { forecastLabel, levelOf } from '../../../lib/floodRisk';
import { distanceMeters } from '../../../lib/geometry';
import { spots } from '../../../services/floodData';
import type { FloodSpot, Place, PlaceRecord, Ref, Shelter } from '../../../types';
import { useView } from '../ViewContext';
import { ForecastSegment } from './ForecastSegment';

const DEPTH = { safe: 'var(--depth-dry)', watch: 'var(--depth-watch)', avoid: 'var(--depth-flooded)' } as const;

interface PlacePanelProps {
  target: Ref;
  saved: Record<string, boolean>;
  alertsOn: Record<number, boolean>;
  onDirections: () => void;
  onStart: () => void;
  onSave: () => void;
  onAlert: () => void;
  onShare: () => void;
  onSelectStep: (step: number) => void;
}

function nearestSpot(record: PlaceRecord): FloodSpot {
  let best = spots[0];
  let bestDistance = Infinity;
  spots.forEach((spot) => {
    const distance = distanceMeters(spot.p, record.p);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = spot;
    }
  });
  return best;
}

/** Phone: mirror the content-fitted sheet height so the attribution can sit just above it. */
export function useSheetHeightVar() {
  useLayoutEffect(() => {
    if (innerWidth >= 768) return undefined;
    const sheet = document.getElementById('sheet');
    const app = document.getElementById('app');
    if (!sheet || !app) return undefined;
    const report = () => app.style.setProperty('--sheetHActual', `${Math.round(sheet.getBoundingClientRect().height)}px`);
    report();
    if (typeof ResizeObserver === 'undefined') return () => app.style.removeProperty('--sheetHActual');
    const observer = new ResizeObserver(report);
    observer.observe(sheet);
    return () => {
      observer.disconnect();
      app.style.removeProperty('--sheetHActual');
    };
  }, []);
}

/** Place detail: title, flood status, actions, and the 4-step depth forecast. */
export function PlacePanel({ target, saved, alertsOn, onDirections, onStart, onSave, onAlert, onShare, onSelectStep }: PlacePanelProps) {
  const view = useView();
  const { copy, step } = view;
  useSheetHeightVar();
  const record = view.resolve(target);
  const kind = target.kind;
  const spot = kind === 's' ? (record as FloodSpot) : nearestSpot(record);
  const level = levelOf(spot.d[step]);
  const subtitle =
    kind === 'h' ? `${copy.type[(record as Shelter).ty]} · ${copy.open}` : kind === 's' ? copy.type.s : (record as Place).sub || copy.type.p;
  const isSaved = Boolean(saved[kind + target.i]);
  const alertOn = Boolean(alertsOn[target.i]);
  const tallest = Math.max(45, ...spot.d);

  return (
    <>
      <div>
        <h1 className="h1">{view.nameOf(record)}</h1>
        <div className="sub">
          {subtitle} · {view.distance(record)} {copy.away}
        </div>
      </div>
      <span className="status">
        <i style={{ background: DEPTH[level] }} />
        {kind === 's' ? `${spot.d[step]} cm · ${copy[level]}` : `${copy.nearRisk}: ${copy[level]}`}
      </span>
      <div className="acts">
        {kind !== 's' ? (
          <>
            <button className="act pri" id="pDir" type="button" onClick={onDirections}>
              <Icon name="dir" style={{ color: '#fff' }} />
              {copy.dir}
            </button>
            <button className="act ico" id="pStart" type="button" aria-label={copy.start} title={copy.start} onClick={onStart}>
              <Icon name="nav" />
            </button>
          </>
        ) : (
          <button className={`act${alertOn ? ' pri' : ''}`} id="pAlert" type="button" onClick={onAlert}>
            <Icon name="bell" />
            {alertOn ? copy.alertOn : copy.alertMe}
          </button>
        )}
        <button
          className="act ico"
          id="pSave"
          type="button"
          aria-label={isSaved ? copy.saved : copy.save}
          aria-pressed={isSaved}
          title={isSaved ? copy.saved : copy.save}
          onClick={onSave}
        >
          <Icon name="star" style={isSaved ? { fill: 'currentColor' } : undefined} />
        </button>
        <button className="act ico" id="pShare" type="button" aria-label={copy.share} title={copy.share} onClick={onShare}>
          <Icon name="share" />
        </button>
      </div>
      <div className="sec">
        {copy.forecast} · {view.nameOf(spot)}
      </div>
      <div className="bars">
        {spot.d.map((depth, i) => (
          <div className="bar" key={i}>
            <b>{depth}</b>
            <span
              style={{
                height: `${Math.max(4, (depth / tallest) * 60)}px`,
                background: DEPTH[levelOf(depth)],
                opacity: i === step ? 1 : 0.4,
              }}
            />
            {forecastLabel(copy, i)}
          </div>
        ))}
      </div>
      <ForecastSegment onSelect={onSelectStep} />
    </>
  );
}
