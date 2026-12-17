import type { Map as MapLibreMap } from 'maplibre-gl';
import { iconSvg } from '../../components/icons';
import { HOME, SHICON, places, shelters } from '../../data/places';
import { spots } from '../../data/floodSpots';
import type { Copy } from '../../i18n';
import type { AppState, NavRuntime, PlaceRecord, Ref, RouteKind, ShelterType } from '../../types';
import { levelOf } from '../floodRisk';
import { alongPath, distanceMeters, routeMidpoint } from '../geometry';
import type { RouteService } from '../routeService';
import { setBuildingVisibility } from './buildings';
import { updateFlood } from './floodLayer';
import type { MarkerManager } from './markers';
import type { createRadar } from './radar';
import type { Rider } from './navigationSim';
import { updateRoutes } from './routeLayer';
import { ensureTrafficLayer } from './traffic';

const SHELTER_COLORS: Record<ShelterType, string> = { P: '#1A73E8', K: '#E37400', M: '#9334E6' };
/* Place/shelter markers this close to the route destination merge into its flag. */
const DESTINATION_MERGE_METERS = 200;

const cssVar = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';

export interface SceneEnv {
  getState: () => AppState;
  getNav: () => NavRuntime;
  getMap: () => MapLibreMap | null;
  isReady: () => boolean;
  markers: MarkerManager;
  rider: Rider;
  radar: ReturnType<typeof createRadar>;
  routeService: RouteService;
  copy: () => Copy;
  nameOf: (record: PlaceRecord) => string;
  resolve: (ref: Ref) => PlaceRecord;
  callbacks: { openPlace: (ref: Ref) => void; selectRoute: (kind: RouteKind) => void };
}

/**
 * Draws everything the dashboard state implies on the map: overlay layers,
 * flood labels, landmark and shelter pins, route bubbles, and the rider.
 */
export function createScene(env: SceneEnv) {
  const { markers, rider, radar, routeService } = env;

  function draw(): void {
    const map = env.getMap();
    if (!map) return;
    const state = env.getState();
    const nav = env.getNav();
    const copy = env.copy();
    const { view, cat, cur, R: route, sel, T: step } = state;
    const brand = cssVar('--brand');
    const halo = cssVar('--route-halo');
    const alt = cssVar('--mute');
    const colors = { safe: cssVar('--dry'), watch: cssVar('--amber'), avoid: cssVar('--crimson') };

    markers.clear();
    rider.marker = null;

    const showFlood = state.lay.flood && !(view === 'explore' && cat >= 0 && cat !== 3);
    const routesOn = Boolean(route && (view === 'dir' || view === 'nav' || view === 'explore'));
    const destination = routesOn && route ? (cur ? env.resolve(cur).p : route[sel][route[sel].length - 1]) : null;

    if (env.isReady()) {
      radar.setVisible(map, state.lay.radar && view !== 'nav' && view !== 'place', step);
      ensureTrafficLayer(map, step, state.lay.traffic);
      updateFlood(map, { show: showFlood, colors, spots, step, selectedIndex: cur && cur.kind === 's' ? cur.i : -1 });
      setBuildingVisibility(map, state.lay.b3d);
      updateRoutes(map, { routesOn, route, view, selected: sel, step, colors: { ...colors, brand, halo, alt }, maxWater: routeService.maxWater });
    }

    if (showFlood && view !== 'nav' && view !== 'dir') {
      spots.forEach((spot, index) => {
        const depth = spot.d[step];
        const level = levelOf(depth);
        const color = colors[level];
        const selected = cur && cur.kind === 's' && cur.i === index;
        const ring = selected ? `box-shadow:0 0 0 4px color-mix(in srgb,${color} 30%,transparent)` : '';
        /* Keep the destination's depth badge beside the flag rather than under it. */
        const atDestination = Boolean(destination && cur && cur.kind === 's' && cur.i === index);
        markers.add(
          spot.p,
          `<span class="flood-lbl ${level}" style="--c:${color};${ring}">${iconSvg(level === 'safe' ? 'check' : 'warn')}<span>${depth} cm</span></span>`,
          {
            click: () => env.callbacks.openPlace({ kind: 's', i: index }),
            title: `${env.nameOf(spot)}, ${depth} cm, ${copy[level]}`,
            offset: atDestination ? [-58, 0] : undefined,
            z: 600 + index,
          },
        );
      });
    }

    if (state.lay.places && (view === 'explore' || view === 'search')) {
      places.forEach((place, index) => {
        if (index === 0 || (view === 'explore' && cat >= 0)) return;
        if (destination && distanceMeters(place.p, destination) < DESTINATION_MERGE_METERS) return;
        const selected = cur && cur.kind === 'p' && cur.i === index;
        markers.add(place.p, `<span class="map-pin place${selected ? ' on' : ''}">${iconSvg('pin')}</span>`, {
          click: () => env.callbacks.openPlace({ kind: 'p', i: index }),
          title: env.nameOf(place),
          z: 300 + index,
        });
      });
    }

    if (state.lay.shelters) {
      shelters.forEach((shelter, index) => {
        const visible = view === 'explore' && (cat < 0 || cat === 0 || (cat === 1 && shelter.ty === 'P') || (cat === 2 && shelter.ty === 'K'));
        if (!visible) return;
        if (destination && distanceMeters(shelter.p, destination) < DESTINATION_MERGE_METERS) return;
        const selected = cur && cur.kind === 'h' && cur.i === index;
        markers.add(
          shelter.p,
          `<span class="map-pin${selected ? ' on' : ''}" style="--c:${SHELTER_COLORS[shelter.ty]}">${iconSvg(SHICON[shelter.ty] as 'mall' | 'fuel' | 'market')}</span>`,
          { click: () => env.callbacks.openPlace({ kind: 'h', i: index }), title: env.nameOf(shelter), z: 400 + index },
        );
      });
    }

    if (routesOn && route) {
      if (view === 'dir') {
        (['dry', 'fast'] as RouteKind[]).forEach((kind) => {
          const water = routeService.maxWater(route, kind, step);
          const tone = kind === 'dry' ? brand : water >= 25 ? colors.avoid : water >= 10 ? colors.watch : alt;
          const minutes = routeService.eta(route, kind, step, state.mode);
          const label = kind === 'dry' ? copy.best : copy.fastest;
          markers.add(
            routeMidpoint(route[kind]),
            `<button class="route-bub${kind === sel ? ' on' : ''}" style="--c:${tone}" aria-pressed="${kind === sel}" aria-label="${label}, ${minutes} ${copy.min}"><b>${minutes} ${copy.min}</b><small>${copy[levelOf(water)]}</small></button>`,
            { click: () => env.callbacks.selectRoute(kind), title: label, offset: [0, -12], z: 800, along: route[kind] },
          );
        });
      }
      if (destination) {
        markers.add(destination, `<span class="dest-pin">${iconSvg('flag')}</span>`, {
          title: cur ? env.nameOf(env.resolve(cur)) : '',
          z: 1200,
        });
      }
    } else if (cur && view === 'place' && cur.kind !== 's') {
      const target = env.resolve(cur);
      markers.add(target.p, `<span class="dest-pin">${iconSvg(cur.kind === 'p' ? 'pin' : 'shelter')}</span>`, {
        title: env.nameOf(target),
        z: 1200,
      });
    }

    const riding = view === 'nav' && nav.path;
    const position = riding && nav.path ? alongPath(nav.path, nav.progress) : null;
    rider.latLng = position ? [position.lat, position.lng] : HOME;
    rider.marker = markers.add(
      rider.latLng,
      `<div class="me-mark${riding ? ' nav-puck' : ''}"><span class="me-halo"></span>${riding ? '<span class="me-arrow-wrap"><i class="me-arrow"></i></span>' : ''}<span class="me-dot"></span></div>`,
      { title: copy.yourLoc, z: 1000 },
    );
    if (position && rider.marker) {
      const arrow = rider.marker.getElement()?.querySelector<HTMLElement>('.me-arrow-wrap');
      if (arrow) arrow.style.transform = `rotate(${position.bear - map.getBearing()}deg)`;
    }
  }

  return { draw };
}
