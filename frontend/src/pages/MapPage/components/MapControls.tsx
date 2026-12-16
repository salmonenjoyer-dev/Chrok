import { Icon } from '../../../components/Icon';
import { COMPASS_SVG } from '../../../components/icons';
import type { IconName } from '../../../components/icons';
import { MAP_ATTRIBUTION } from '../../../lib/map/constants';
import type { AppState, LayerName } from '../../../types';
import { useView } from '../ViewContext';

const LAYER_ROWS: [LayerName, IconName, 'lFlood' | 'lShelters' | 'lPlaces' | 'l3d' | 'lRadar'][] = [
  ['flood', 'drop', 'lFlood'],
  ['shelters', 'shelter', 'lShelters'],
  ['places', 'pin', 'lPlaces'],
  ['b3d', 'cube', 'l3d'],
  ['radar', 'cloud', 'lRadar'],
];

interface MapControlsProps {
  state: AppState;
  wide: boolean;
  isDark: boolean;
  hideFabs: boolean;
  mapFailed: boolean;
  onToggleTheme: () => void;
  onToggleLayerPanel: () => void;
  onToggleLayer: (name: LayerName) => void;
  onResetCompass: () => void;
  onLocate: () => void;
  onDirections: () => void;
}

/** Right-hand buttons, the layers popover, the depth legend, and the map attribution. */
export function MapControls(props: MapControlsProps) {
  const { state, isDark } = props;
  const { copy } = useView();
  const { view } = state;
  const searching = view === 'search';
  const navigating = view === 'nav';
  const themeLabel = isDark ? copy.themeToLight : copy.themeToDark;

  return (
    <>
      <button
        className="rb glass head-theme"
        id="themeBtn"
        hidden={searching}
        aria-label={themeLabel}
        aria-pressed={isDark}
        title={themeLabel}
        onClick={props.onToggleTheme}
      >
        <Icon name={isDark ? 'sun' : 'moon'} />
      </button>

      <div className="fab-r high" id="fabTop" hidden={searching || navigating}>
        <button className="rb glass" id="layBtn" aria-label="Map layers" onClick={props.onToggleLayerPanel}>
          <Icon name="layers" />
        </button>
        <button
          className="rb glass"
          id="compass"
          aria-label={copy.north}
          title={copy.north}
          onClick={props.onResetCompass}
          dangerouslySetInnerHTML={{ __html: COMPASS_SVG }}
        />
      </div>

      <div className="layers glass" id="layers" hidden={!state.showLay}>
        <h3>{copy.layers}</h3>
        <button className="lay trow" aria-pressed={state.lay.traffic} aria-label={copy.lTraffic} onClick={() => props.onToggleLayer('traffic')}>
          <span className="sq">
            <Icon name="car" />
          </span>
          <span className="tx">
            {copy.lTraffic}
            <small>{copy.lTrafficSub}</small>
          </span>
          <span className="sw" aria-hidden="true" />
        </button>
        {LAYER_ROWS.map(([name, icon, label]) => (
          <button key={name} className="lay" aria-pressed={state.lay[name]} aria-label={copy[label]} onClick={() => props.onToggleLayer(name)}>
            <span className="sq">
              <Icon name={icon} />
            </span>
            {copy[label]}
          </button>
        ))}
      </div>

      <div className="legend" id="legend" hidden={searching || navigating} role="group" aria-label={copy.water}>
        <div className="legend-head">
          <span className="legend-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <path d="M3 8c2.2 0 2.2-1.6 4.5-1.6S9.7 8 12 8s2.2-1.6 4.5-1.6S18.8 8 21 8M3 12.5c2.2 0 2.2-1.6 4.5-1.6s2.2 1.6 4.5 1.6 2.2-1.6 4.5-1.6 2.3 1.6 4.5 1.6M3 17c2.2 0 2.2-1.6 4.5-1.6s2.2 1.6 4.5 1.6 2.2-1.6 4.5-1.6 2.3 1.6 4.5 1.6" />
            </svg>
          </span>
          <span>{copy.water}</span>
        </div>
        <div className="legend-rows">
          <div className="legend-row">
            <i style={{ background: 'var(--dry)' }} />
            <span>{copy.safe}</span>
            <small>&lt;10 cm</small>
          </div>
          <div className="legend-row">
            <i style={{ background: 'var(--amber)' }} />
            <span>{copy.watch}</span>
            <small>10–24 cm</small>
          </div>
          <div className="legend-row">
            <i style={{ background: 'var(--crimson)' }} />
            <span>{copy.avoid}</span>
            <small>≥25 cm</small>
          </div>
        </div>
      </div>

      <div
        className="fab-r low"
        id="fabBot"
        hidden={searching || navigating}
        style={props.hideFabs ? { opacity: 0, pointerEvents: 'none' } : undefined}
      >
        <button className="rb glass" id="locate" aria-label="Show demo start" onClick={props.onLocate}>
          <Icon name="locate" />
        </button>
        <button className="rb glass dirb" id="dirFab" aria-label="Directions" hidden={view !== 'explore'} onClick={props.onDirections}>
          <Icon name="dir" />
        </button>
      </div>

      <div className="attr" id="attr" hidden={navigating || props.mapFailed} dangerouslySetInnerHTML={{ __html: MAP_ATTRIBUTION }} />
    </>
  );
}
