import type { Map as MapLibreMap, LngLatBoundsLike } from 'maplibre-gl';
import type { Layout, LatLng, RouteModel } from '../../types';
import { BUILDING_PITCH, HOME_CAMERA } from './constants';

interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** [[west, south], [east, north]] around both route options. */
function routeBounds(route: RouteModel): [[number, number], [number, number]] {
  return [...route.fast, ...route.dry].reduce<[[number, number], [number, number]]>(
    (box, [lat, lng]) => [
      [Math.min(box[0][0], lng), Math.min(box[0][1], lat)],
      [Math.max(box[1][0], lng), Math.max(box[1][1], lat)],
    ],
    [[Infinity, Infinity], [-Infinity, -Infinity]],
  );
}

/** Camera framing. `getLayout()` reports the current drawer/sheet geometry. */
export function createCamera({ getMap, getLayout, is3D }: { getMap: () => MapLibreMap | null; getLayout: () => Layout; is3D: () => boolean }) {
  /* MapLibre applies padding after the target zoom, so the same left/bottom
     padding keeps pins centered in the visible area at every zoom level. */
  function framePadding(): Padding {
    const layout = getLayout();
    if (layout.wide) return { top: 0, right: 0, bottom: 0, left: layout.drawerOpen ? layout.drawerPx + 28 : 0 };
    return { top: 0, right: 0, bottom: Math.round(layout.sheetPx || 0), left: 0 };
  }

  function measure(selector: string): DOMRect | null {
    const element = document.querySelector(selector);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 ? rect : null;
  }

  /* Keep the home route clear of the chips, control stack and forecast pill. */
  function homePadding(map: MapLibreMap): Padding {
    if (getLayout().wide) return { top: 150, left: 40, right: 110, bottom: 230 };
    const box = map.getContainer().getBoundingClientRect();
    const chips = measure('#chips');
    const stack = measure('.ctrl-stack');
    const pill = measure('.forecast-pill') ?? measure('#sheet');
    const top = chips ? Math.round(chips.bottom - box.top + 16) : 150;
    const right = stack ? Math.round(stack.width + 24) : 76;
    const bottom = pill ? Math.round(box.bottom - pill.top + 16) : 230;
    return { top, left: 32, right, bottom };
  }

  /* Explore opens framed on the preview route, clear of the floating top and bottom pieces. */
  function home(instant = false, route: RouteModel | null = null): void {
    const map = getMap();
    if (!map) return;
    const pitch = is3D() ? BUILDING_PITCH : HOME_CAMERA.pitch;
    let camera = { ...HOME_CAMERA, center: [...HOME_CAMERA.center] as [number, number], pitch, padding: framePadding() };
    if (route) {
      const padding = homePadding(map);
      const fit = fitCamera(routeBounds(route), padding, pitch, HOME_CAMERA.bearing);
      if (fit) camera = { ...camera, center: fit.center as [number, number], zoom: fit.zoom, padding };
    }
    if (instant) map.jumpTo(camera);
    else map.flyTo({ ...camera, duration: 900, essential: true });
  }

  function flyTo(latLng: LatLng, distance = 1): void {
    const map = getMap();
    if (!map) return;
    map.flyTo({
      center: [latLng[1], latLng[0]],
      zoom: distance < 1 ? 15.8 : 15.2,
      padding: framePadding(),
      duration: 750,
      essential: true,
    });
  }

  /* cameraForBounds with large asymmetric padding is unreliable (it can pick a
     wildly zoomed-out camera on tall tablets). Fit the route at padding 0, measure
     its projected box, scale that to the visible map rectangle, then let flyTo's
     padding move the route's centre into the strip right of the drawer. */
  function fitCamera(bounds: [[number, number], [number, number]], insets: Padding, pitch: number, bearing: number) {
    const map = getMap();
    if (!map) return null;
    let camera: ReturnType<MapLibreMap['cameraForBounds']>;
    try {
      camera = map.cameraForBounds(bounds as LngLatBoundsLike, { padding: 0, maxZoom: 15 });
    } catch {
      return null;
    }
    if (!camera || !camera.center || camera.zoom === undefined) return null;
    const original = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    let zoom = camera.zoom;
    try {
      map.jumpTo({ center: camera.center, zoom: camera.zoom, pitch, bearing });
      const [[west, south], [east, north]] = bounds;
      const points = [[west, south], [west, north], [east, south], [east, north]].map((corner) => map.project(corner as [number, number]));
      const width = Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x));
      const height = Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y));
      const mapWidth = map.getContainer().clientWidth || innerWidth;
      const mapHeight = map.getContainer().clientHeight || innerHeight;
      const availableW = Math.max(80, mapWidth - insets.left - insets.right);
      const availableH = Math.max(80, mapHeight - insets.top - insets.bottom);
      /* Floor keeps a bad measurement from zooming out to the whole country. */
      const scale = Math.max(0.12, Math.min(1, availableW / Math.max(1, width), availableH / Math.max(1, height)) * 0.92);
      zoom = Math.min(15, camera.zoom + Math.log2(scale));
    } catch {
      /* keep the unscaled zoom */
    }
    try {
      map.jumpTo(original);
    } catch {
      /* ignore */
    }
    return { center: camera.center, zoom };
  }

  function flyRoute(route: RouteModel | null): void {
    const map = getMap();
    if (!map || !route) return;
    const layout = getLayout();
    const appHeight = layout.appHeight || innerHeight;
    /* Wide layouts frame the route in the strip right of the drawer. */
    const stack = layout.wide ? null : measure('.ctrl-stack');
    const left = layout.wide ? Math.max(24, (layout.drawerOpen ? layout.drawerPx : 0) + 28) : 32;
    const right = layout.wide ? 100 : stack ? Math.round(stack.width + 24) : 34;
    /* Phone directions frame the route in the gap between header and sheet. */
    const box = map.getContainer().getBoundingClientRect();
    const sheet = layout.wide ? null : measure('#sheet');
    const top = layout.wide ? 32 : Math.round((layout.dirTopBottom || 160) + 24);
    const bottom = layout.wide ? 72 : sheet ? Math.round(box.bottom - sheet.top + 24) : Math.round((layout.sheetPx || appHeight * 0.4) + 24);
    const bounds = routeBounds(route);
    const pitch = map.getPitch();
    const bearing = map.getBearing();
    const fit = fitCamera(bounds, { top, left, right, bottom }, pitch, bearing);
    if (!fit) return;
    map.flyTo({ center: fit.center, zoom: fit.zoom, padding: { top, left, right, bottom }, pitch, bearing, duration: 850, essential: true });
  }

  return { flyRoute, flyTo, home };
}
