import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../components/Icon';
import { COMPASS_SVG } from '../../../components/icons';
import type { IconName } from '../../../components/icons';
import { MAP_ATTRIBUTION } from '../../../lib/map/constants';
import type { StackLayout } from '../../../hooks/usePhoneLayout';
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
  mapFailed: boolean;
  onToggleLayerPanel: () => void;
  onToggleLayer: (name: LayerName) => void;
  onResetCompass: () => void;
  onLocate: () => void;
  onReport?: () => void;
  stackLayout?: StackLayout;
  legendHidden?: boolean;
  attrHidden?: boolean;
}

/** Collapsible flood-depth legend, right-hand control stack, layers popover, and map attribution. */
export function MapControls(props: MapControlsProps) {
  const { state } = props;
  const { copy } = useView();
  const { view } = state;
  const searching = view === 'search';
  const navigating = view === 'nav';
  /* Phones start with the legend collapsed to a round button; wide screens show it open. */
  const [legendOpen, setLegendOpen] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 768px)').matches,
  );
  const legendRef = useRef<HTMLDivElement>(null);
  const layersRef = useRef<HTMLDivElement>(null);
  const layersBtnRef = useRef<HTMLButtonElement>(null);
  const layersWasOpen = useRef(false);
  const [attrOpen, setAttrOpen] = useState(false);

  /* Closing the Layers panel hands focus back to its trigger unless focus already moved elsewhere. */
  useEffect(() => {
    const active = document.activeElement;
    if (layersWasOpen.current && !state.showLay && (active === document.body || layersRef.current?.contains(active))) {
      layersBtnRef.current?.focus();
    }
    layersWasOpen.current = state.showLay;
  }, [state.showLay]);
  const attrRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAttrOpen(false);
  }, [state.view]);

  useEffect(() => {
    if (!attrOpen) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!attrRef.current?.contains(event.target as Node)) setAttrOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAttrOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [attrOpen]);

  /* Phone legend is a popover: outside taps (including the map) and Escape dismiss it. */
  useEffect(() => {
    if (!legendOpen || searching || navigating) return undefined;
    if (typeof window.matchMedia !== 'function' || !window.matchMedia('(max-width: 767px)').matches) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!legendRef.current?.contains(event.target as Node)) setLegendOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLegendOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [legendOpen, searching, navigating]);
  const legendRows: { level: 'safe' | 'watch' | 'avoid'; color: string; range: string }[] = [
    { level: 'safe', color: 'var(--depth-dry)', range: '<10 cm' },
    { level: 'watch', color: 'var(--depth-watch)', range: '10–24 cm' },
    { level: 'avoid', color: 'var(--depth-flooded)', range: '≥25 cm' },
  ];

  return (
    <>
      <div className="side-col">
        <div
          className={`legend${legendOpen ? ' open' : ''}`}
          id="legend"
          ref={legendRef}
          hidden={searching || navigating}
          role="group"
          aria-label={copy.floodDepth}
          style={props.legendHidden ? { visibility: 'hidden' } : undefined}
        >
          <button
            className="legend-toggle"
            id="legendToggle"
            type="button"
            aria-label={copy.floodDepthLegend}
            aria-expanded={legendOpen}
            aria-controls="legendRows"
            onClick={() => {
              if (!legendOpen && state.showLay) props.onToggleLayerPanel();
              setLegendOpen((open) => !open);
            }}
          >
            <span className="legend-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M3 8c2.2 0 2.2-1.6 4.5-1.6S9.7 8 12 8s2.2-1.6 4.5-1.6S18.8 8 21 8M3 12.5c2.2 0 2.2-1.6 4.5-1.6s2.2 1.6 4.5 1.6 2.2-1.6 4.5-1.6 2.3 1.6 4.5 1.6M3 17c2.2 0 2.2-1.6 4.5-1.6s2.2 1.6 4.5 1.6 2.2-1.6 4.5-1.6 2.3 1.6 4.5 1.6" />
              </svg>
            </span>
            <span className="legend-title">{legendOpen ? copy.floodDepth : copy.depthChip}</span>
            <Icon name="chevron" />
          </button>
          <div className="legend-rows" id="legendRows" hidden={!legendOpen}>
            <b className="legend-head">{copy.floodDepth}</b>
            {legendRows.map((row) => (
              <div className="legend-row" key={row.level}>
                <i style={{ background: row.color }} />
                <span>{copy[row.level]}</span>
                <small>{row.range}</small>
              </div>
            ))}
          </div>
        </div>

        <div className="stack-wrap">
          <div
            className="ctrl-stack"
            id="ctrlStack"
            hidden={searching || navigating || props.stackLayout === 'none'}
            data-layout={props.stackLayout === 'grid' || props.stackLayout === 'row' ? props.stackLayout : undefined}
          >
            <button
              className="ctrl-btn"
              id="layBtn"
              ref={layersBtnRef}
              type="button"
              data-tour="layers"
              aria-label={copy.layers}
              title={copy.layers}
              aria-pressed={state.showLay}
              aria-expanded={state.showLay}
              aria-controls="layers"
              onClick={props.onToggleLayerPanel}
            >
              <Icon name="layers" />
            </button>
            <button
              className="ctrl-btn ctrl-weather"
              id="weatherBtn"
              type="button"
              aria-label={copy.lRadar}
              title={copy.lRadar}
              aria-pressed={state.lay.radar}
              onClick={() => props.onToggleLayer('radar')}
            >
              <Icon name="weather" />
            </button>
            <button
              className="ctrl-btn"
              id="locate"
              type="button"
              aria-label={copy.myLocation}
              title={copy.locate}
              onClick={props.onLocate}
            >
              <Icon name="locate" />
            </button>
            <span className="ctrl-sep" aria-hidden="true" />
            <button
              className="ctrl-btn ctrl-report"
              id="reportBtn"
              type="button"
              data-tour="report"
              aria-label={copy.reportFlood}
              title={copy.reportFlood}
              onClick={() => props.onReport?.()}
            >
              <Icon name="warn" />
            </button>
          </div>

          <div className="layers" id="layers" ref={layersRef} hidden={!state.showLay}>
            <div className="layers-head">
              <h3>{copy.layers}</h3>
              <button
                className="layers-close"
                id="layersClose"
                type="button"
                aria-label={copy.closeLayers}
                title={copy.closeLayers}
                onClick={props.onToggleLayerPanel}
              >
                <Icon name="close" />
              </button>
            </div>
            <button className="lay trow" type="button" aria-pressed={state.lay.traffic} aria-label={copy.lTraffic} onClick={() => props.onToggleLayer('traffic')}>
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
              <button
                key={name}
                className="lay"
                type="button"
                aria-pressed={state.lay[name]}
                aria-label={copy[label]}
                onClick={() => props.onToggleLayer(name)}
              >
                <span className="sq">
                  <Icon name={icon} />
                </span>
                {copy[label]}
              </button>
            ))}
            <button className="lay compass-row" id="compass" type="button" aria-label={copy.north} title={copy.north} onClick={props.onResetCompass}>
              <span className="sq" dangerouslySetInnerHTML={{ __html: COMPASS_SVG }} />
              {copy.north}
            </button>
          </div>
        </div>
      </div>

      <div className="attr" id="attr" ref={attrRef} hidden={navigating || props.mapFailed}
        style={props.attrHidden ? { visibility: 'hidden' } : undefined}
      >
        <button
          className="attr-btn"
          id="attrToggle"
          type="button"
          aria-label={copy.attribution}
          title={copy.attribution}
          aria-expanded={attrOpen}
          aria-controls="attrPanel"
          onClick={() => setAttrOpen((open) => !open)}
        >
          ©
        </button>
        <div className="attr-panel" id="attrPanel" hidden={!attrOpen} dangerouslySetInnerHTML={{ __html: MAP_ATTRIBUTION }} />
      </div>
    </>
  );
}
