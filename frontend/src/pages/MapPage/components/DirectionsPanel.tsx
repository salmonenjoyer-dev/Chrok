import { Icon } from '../../../components/Icon';
import { FORECAST_MINUTES, levelOf } from '../../../lib/floodRisk';
import { spots } from '../../../services/floodData';
import type { RouteKind, RouteModel } from '../../../types';
import { useView } from '../ViewContext';
import { ForecastSegment } from './ForecastSegment';
import { useSheetHeightVar } from './PlacePanel';

const DEPTH = { safe: 'var(--depth-dry)', watch: 'var(--depth-watch)', avoid: 'var(--depth-flooded)' } as const;

interface DirectionsPanelProps {
  route: RouteModel;
  selected: RouteKind;
  onSelectRoute: (kind: RouteKind) => void;
  onSelectStep: (step: number) => void;
  onStart: () => void;
}

function RouteCard({ route, kind, selected, onSelect }: { route: RouteModel; kind: RouteKind; selected: RouteKind; onSelect: (kind: RouteKind) => void }) {
  const view = useView();
  const { copy, step } = view;
  const avoided = kind === 'dry' ? route.hitF.filter((i) => !route.hitD.includes(i)).length : route.hitF.length;
  const water = view.maxWater(route, kind);
  const minutes = view.eta(route, kind);
  const crossed = route.hitF.filter((i) => spots[i].d[step] >= 10).length;
  const message = kind === 'dry' ? copy.avoids(avoided) : copy.fastSub(crossed);
  return (
    <button className="route" aria-pressed={selected === kind} onClick={() => onSelect(kind)}>
      <span className="rn">{kind === 'dry' ? copy.best : copy.fastest}</span>
      <span className="eta">
        {minutes}
        <small>{copy.min}</small>
      </span>
      <span className="m">
        {(kind === 'dry' ? route.dk : route.fk).toFixed(1)} {copy.km} · {view.clock(minutes + FORECAST_MINUTES[step])} {copy.arr}
      </span>
      <span className="m route-depth">
        <i style={{ background: DEPTH[levelOf(water)] }} />
        {message} · {copy.water} {water} cm
      </span>
    </button>
  );
}

/** The directions panel: forecast selector, both route cards, and Start. */
export function DirectionsPanel({ route, selected, onSelectRoute, onSelectStep, onStart }: DirectionsPanelProps) {
  const { copy } = useView();
  useSheetHeightVar();
  return (
    <>
      <ForecastSegment onSelect={onSelectStep} />
      <RouteCard route={route} kind="dry" selected={selected} onSelect={onSelectRoute} />
      <RouteCard route={route} kind="fast" selected={selected} onSelect={onSelectRoute} />
      <button className="go" id="go" onClick={onStart}>
        <Icon name="nav" />
        {copy.start}
      </button>
      <div className="note">{copy.demo}</div>
    </>
  );
}
