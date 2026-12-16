import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import type { AppState, LatLng, NavRuntime, PathData, Position } from '../../types';
import { alongPath } from '../geometry';
import { NAVIGATION_ZOOM } from './constants';

const TRIP_SECONDS = 52;
const INITIAL_CAMERA_MS = 900;
const RECENTER_CAMERA_MS = 500;
/* Rider arrow: responsive, 18 m ahead. */
const RIDER_LOOKAHEAD_METERS = 18;
const RIDER_HEADING_TAU = 1 / 9;
/* Camera: calm follow, 60 m ahead, 1.2 s time constant, 6° dead zone. */
const CAMERA_LOOKAHEAD_METERS = 60;
const CAMERA_BEARING_TAU = 1.2;
const CAMERA_DEAD_ZONE_DEG = 6;
const NAV_PITCH_3D = 55;
const NAV_PITCH_FLAT = 0;

export interface Rider {
  marker: Marker | null;
  latLng: LatLng | null;
}

/** Exponential angle smoothing; `tauSeconds` is the time to close ~63% of the turn. */
export function smoothAngle(current: number | null, target: number, deltaSeconds: number, tauSeconds: number): number {
  if (current === null) return target;
  const turn = ((target - current + 540) % 360) - 180;
  const blend = 1 - Math.exp(-deltaSeconds / Math.max(tauSeconds, 1e-6));
  return (current + turn * blend + 360) % 360;
}

/** Leaves the camera bearing alone while the target heading is within `deadZone` degrees. */
export function deadZoneAngle(current: number, target: number, deadZone = CAMERA_DEAD_ZONE_DEG): number {
  const turn = ((target - current + 540) % 360) - 180;
  return Math.abs(turn) >= deadZone ? target : current;
}

function headingBetween(from: Position, to: { lat: number; lng: number }): number {
  if (to.lat === from.lat && to.lng === from.lng) return from.bear;
  const bearing =
    (Math.atan2((to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180), to.lat - from.lat) * 180) / Math.PI;
  return (bearing + 360) % 360;
}

function headingAhead(path: PathData, progress: number, lookaheadMeters: number): number {
  const current = alongPath(path, progress);
  const aheadProgress = Math.min(1, progress + lookaheadMeters / Math.max(path.total, 1));
  return headingBetween(current, alongPath(path, aheadProgress));
}

interface SimOptions {
  getState: () => AppState;
  getNav: () => NavRuntime;
  getMap: () => MapLibreMap | null;
  rider: Rider;
  onProgress: () => void;
}

/**
 * Advances the simulated rider along the chosen route each animation frame:
 * moves the rider marker, keeps the camera following, and reports progress.
 */
export function createNavigationSim({ getState, getNav, getMap, rider, onProgress }: SimOptions) {
  let lastFrame = 0;
  let lastReport = 0;
  let cameraLockUntil = 0;
  let following = false;
  let riderHeading: number | null = null;
  let cameraBearing: number | null = null;
  let cameraTarget: number | null = null;
  let navZoom = NAVIGATION_ZOOM;

  const pitchFor = (state: AppState): number => (state.lay.b3d ? NAV_PITCH_3D : NAV_PITCH_FLAT);

  function setRiderPosition(position: Position, bearing: number): void {
    rider.latLng = [position.lat, position.lng];
    if (!rider.marker) return;
    rider.marker.setLngLat([position.lng, position.lat]);
    const arrow = rider.marker.getElement()?.querySelector<HTMLElement>('.me-arrow-wrap');
    /* The marker is viewport-aligned; subtract the map's rotation so the
       heading chevron stays aligned with the route on screen. */
    if (arrow) arrow.style.transform = `rotate(${bearing - (getMap()?.getBearing() ?? 0)}deg)`;
  }

  function tick(timestamp: number): void {
    const delta = Math.min(0.05, (timestamp - lastFrame) / 1000 || 0);
    lastFrame = timestamp;
    const state = getState();
    const nav = getNav();
    const map = getMap();
    if (state.view !== 'nav' || !nav.path || !map) return;
    if (nav.progress < 1) nav.progress = Math.min(1, nav.progress + delta / TRIP_SECONDS);
    const position = alongPath(nav.path, nav.progress);

    riderHeading = smoothAngle(
      riderHeading,
      headingAhead(nav.path, nav.progress, RIDER_LOOKAHEAD_METERS),
      delta,
      RIDER_HEADING_TAU,
    );
    setRiderPosition(position, riderHeading);

    const rawCameraTarget = headingAhead(nav.path, nav.progress, CAMERA_LOOKAHEAD_METERS);
    if (cameraBearing === null || cameraTarget === null) {
      cameraBearing = rawCameraTarget;
      cameraTarget = rawCameraTarget;
    } else {
      cameraTarget = deadZoneAngle(cameraTarget, rawCameraTarget);
      cameraBearing = smoothAngle(cameraBearing, cameraTarget, delta, CAMERA_BEARING_TAU);
    }
    const pitch = pitchFor(state);

    if (state.follow && !following) {
      following = true;
      cameraLockUntil = timestamp + RECENTER_CAMERA_MS;
      map.easeTo({
        center: [position.lng, position.lat],
        zoom: navZoom,
        pitch,
        bearing: cameraBearing,
        duration: RECENTER_CAMERA_MS,
        essential: true,
      });
    } else if (!state.follow) {
      following = false;
    } else if (timestamp >= cameraLockUntil) {
      /* Position and camera share one animation frame. Repeated easeTo calls
         restart interpolation and stutter; jumpTo is smooth with continuous input. */
      map.jumpTo({
        center: [position.lng, position.lat],
        zoom: navZoom,
        pitch,
        bearing: cameraBearing,
      });
    }
    if (timestamp - lastReport > 160) {
      onProgress();
      lastReport = timestamp;
    }
    if (nav.progress >= 1 && !nav.arrived) {
      nav.arrived = true;
      onProgress();
    }
  }

  function begin(): void {
    const map = getMap();
    const nav = getNav();
    if (!map || !nav.path) return;
    const state = getState();
    const start = alongPath(nav.path, 0);
    lastFrame = 0;
    riderHeading = headingAhead(nav.path, 0, RIDER_LOOKAHEAD_METERS);
    cameraTarget = headingAhead(nav.path, 0, CAMERA_LOOKAHEAD_METERS);
    cameraBearing = cameraTarget;
    navZoom = Math.max(map.getZoom(), NAVIGATION_ZOOM);
    following = true;
    cameraLockUntil = performance.now() + INITIAL_CAMERA_MS;
    setRiderPosition(start, riderHeading);
    map.easeTo({
      center: [start.lng, start.lat],
      zoom: navZoom,
      pitch: pitchFor(state),
      bearing: cameraBearing,
      duration: INITIAL_CAMERA_MS,
      essential: true,
    });
  }

  return { begin, tick };
}

/** Assert-based self-check for the pure camera-angle helpers (dev only). */
export function selfCheckNavigationSim(): void {
  const check = (condition: boolean, message: string) => {
    if (!condition) throw new Error(`navigationSim self-check: ${message}`);
  };
  check(deadZoneAngle(10, 14, 6) === 10, 'ignores heading changes under the dead zone');
  check(deadZoneAngle(10, 16, 6) === 16, 'accepts heading changes at the dead zone');
  check(deadZoneAngle(10, 17, 6) === 17, 'accepts heading changes past the dead zone');
  check(deadZoneAngle(358, 2, 6) === 358, 'wraps the dead zone across north');
  check(deadZoneAngle(2, 358, 6) === 2, 'wraps the dead zone across north the other way');
  const expected = 90 * (1 - Math.exp(-1 / 1.2));
  check(Math.abs(smoothAngle(0, 90, 1, 1.2) - expected) < 1e-9, 'smooths with the time constant');
  const wrapped = smoothAngle(350, 10, 1, 1.2);
  check(wrapped > 0 && wrapped < 10, 'turns the short way across north');
}
if (import.meta.env.DEV) selfCheckNavigationSim();
