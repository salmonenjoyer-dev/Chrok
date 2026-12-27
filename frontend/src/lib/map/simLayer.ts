import type { ExpressionSpecification, ImageSource, Map as MapLibreMap } from 'maplibre-gl';
import { REPLAY_WET_CM, replayGeoJSON } from '../floodReplay';
import { SIM_BOUNDS, type FloodSim } from '../floodSim';
import { DEPTH_COLORS } from '../reportedStreets';
import { labelAnchorId } from './anchor';
import type { ThemeName } from './constants';
import { REPORTED_LINE } from './reportedLayer';

const SIM = 'chrok-flood-sim';
const REPLAY = 'chrok-flood-replay';
const [W, S, E, N] = SIM_BOUNDS;

const opacity = (theme: ThemeName) => (theme === 'dark' ? 0.85 : 0.8);

/** The replay as coloured streets, in the same place as the picture. A new time only changes the filter and colour. */
function updateReplay(map: MapLibreMap, sim: FloodSim, show: boolean, theme: ThemeName): void {
  const visible = show && sim.replay !== null;
  const depth: ExpressionSpecification = ['get', `c${sim.pick.step}`];
  const color: ExpressionSpecification = [
    'step', depth, DEPTH_COLORS.ankle, 17.5, DEPTH_COLORS.hub, 30, DEPTH_COLORS.exhaust, 42.5, DEPTH_COLORS.knee,
  ];
  if (!map.getSource(REPLAY)) {
    /* Also the way back after a style swap, which drops the sources. */
    if (!visible || !sim.replay) return;
    map.addSource(REPLAY, { type: 'geojson', data: replayGeoJSON(sim.replay) });
    map.addLayer(
      {
        id: REPLAY,
        type: 'line',
        source: REPLAY,
        filter: ['>=', depth, REPLAY_WET_CM],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': color,
          'line-opacity': opacity(theme),
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2, 15, 5, 18, 9],
        },
      },
      map.getLayer(REPORTED_LINE) ? REPORTED_LINE : labelAnchorId(map),
    );
    return;
  }
  if (visible) {
    map.setFilter(REPLAY, ['>=', depth, REPLAY_WET_CM]);
    map.setPaintProperty(REPLAY, 'line-color', color);
    map.setPaintProperty(REPLAY, 'line-opacity', opacity(theme));
  }
  map.setLayoutProperty(REPLAY, 'visibility', visible ? 'visible' : 'none');
}

/** The simulated water: above the roads, under the reported streets and the names. */
export function updateSim(map: MapLibreMap, sim: FloodSim, show: boolean, theme: ThemeName): void {
  updateReplay(map, sim, show, theme);
  const visible = show && sim.url !== null;
  const source = map.getSource(SIM) as ImageSource | undefined;
  if (!source) {
    if (!visible || !sim.url) return;
    map.addSource(SIM, { type: 'image', url: sim.url, coordinates: [[W, N], [E, N], [E, S], [W, S]] });
    map.addLayer(
      { id: SIM, type: 'raster', source: SIM, paint: { 'raster-opacity': opacity(theme), 'raster-fade-duration': 0 } },
      map.getLayer(REPORTED_LINE) ? REPORTED_LINE : labelAnchorId(map),
    );
    return;
  }
  if (sim.url && source.url !== sim.url) source.updateImage({ url: sim.url });
  map.setPaintProperty(SIM, 'raster-opacity', opacity(theme));
  map.setLayoutProperty(SIM, 'visibility', visible ? 'visible' : 'none');
}
