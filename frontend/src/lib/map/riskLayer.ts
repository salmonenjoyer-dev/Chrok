import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { AreaFile } from '../areas';
import { labelAnchorId } from './anchor';
import { emptyFeatureCollection, type ThemeName } from './constants';
import { REPORTED_LINE } from './reportedLayer';

const RISK = 'chrok-risk';

/** Streets the model ranks high. Dashed and not blue: blue means a depth that a person reported. */
export function ensureRiskLayer(map: MapLibreMap, theme: ThemeName): void {
  if (!map.getSource(RISK)) map.addSource(RISK, { type: 'geojson', data: emptyFeatureCollection() });
  if (map.getLayer(RISK)) return;
  map.addLayer(
    {
      id: RISK,
      type: 'line',
      source: RISK,
      layout: { 'line-join': 'round', visibility: 'none' },
      paint: {
        'line-color': theme === 'dark' ? '#D79BF5' : '#8E3BBF',
        'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1, 14, 2, 17, 3.5, 20, 6],
        'line-dasharray': [2.5, 1.5],
      },
    },
    map.getLayer(REPORTED_LINE) ? REPORTED_LINE : labelAnchorId(map),
  );
}

const drawn = new WeakMap<GeoJSONSource, GeoJSON.FeatureCollection>();

/** Null means today is not a warning day. */
export function updateRisk(map: MapLibreMap, streets: AreaFile | null, show: boolean): void {
  const source = map.getSource(RISK) as GeoJSONSource | undefined;
  if (!source) return;
  if (streets?.status === 'ok' && drawn.get(source) !== streets.data) {
    source.setData(streets.data);
    drawn.set(source, streets.data);
  }
  map.setLayoutProperty(RISK, 'visibility', show && streets?.status === 'ok' ? 'visible' : 'none');
}
