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
  /* The open map area between the floating chips, control stack and bottom pieces. */
  function freePadding(map: MapLibreMap): Padding {
    const box = map.getContainer().getBoundingClientRect();
    const chips = measure('#chips');
    const stack = measure('.ctrl-stack');
    const pill = measure('.forecast-pill') ?? measure('#sheet');
    return {
      top: chips ? Math.round(chips.bottom - box.top + 16) : 150,
      right: stack ? Math.round(stack.width + 24 + (box.right - stack.right)) : 76,
      left: getLayout().wide ? 40 : 32,
      bottom: pill ? Math.round(box.bottom - pill.top + 16) : 230,
    };
  }

  function homePadding(map: MapLibreMap, route: RouteModel, pitch: number): Padding {
    const layout = getLayout();
    const box = map.getContainer().getBoundingClientRect();
    const chips = measure('#chips');
    const stack = measure('.ctrl-stack');
    const pill = measure('.forecast-pill') ?? measure('#sheet');
    const top = chips ? Math.round(chips.bottom - box.top + 16) : 150;
    const right = stack ? Math.round(stack.width + 24 + (box.right - stack.right)) : 76;
    const left = layout.wide ? 40 : 32;
    const bottom = pill ? Math.round(box.bottom - pill.top + 16) : 230;
    const padding = { top, left, right, bottom };
    if (!pill) return padding;
    /* The forecast pill only limits the route when its horizontal span overlaps it. */
    const probe = { ...padding, bottom: 40 };
    const fit = fitCamera(routeBounds(route), probe, pitch, HOME_CAMERA.bearing);
    if (!fit) return padding;
    const mapWidth = map.getContainer().clientWidth || innerWidth;
    const centerX = probe.left + (mapWidth - probe.left - probe.right) / 2;
    const overlapsX = centerX - fit.width / 2 < pill.right - box.left && centerX + fit.width / 2 > pill.left - box.left;
    return overlapsX ? padding : probe;
  }

  /* Explore opens centred on the demo start (or framed on a route), clear of the floating pieces. */
  function home(instant = false, route: RouteModel | null = null): void {
    const map = getMap();
    if (!map) return;
    const pitch = is3D() ? BUILDING_PITCH : HOME_CAMERA.pitch;
    let camera = { ...HOME_CAMERA, center: [...HOME_CAMERA.center] as [number, number], pitch, padding: freePadding(map) };
    if (route) {
      const padding = homePadding(map, route, pitch);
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
     padding move the route's centre into that rectangle. */
  function fitCamera(bounds: [[number, number], [number, number]], insets: Padding, pitch: number, bearing: number) {
    const map = getMap();
    if (!map) return null;
    const original = {
      center: map.getCenter(),
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
      padding: map.getPadding(),
    };
    let camera: ReturnType<MapLibreMap['cameraForBounds']>;
    try {
      /* cameraForBounds adds the map's current edge padding even when padding: 0 is
         passed, so clear it first to keep framing independent of the previous view. */
      map.jumpTo({ padding: { top: 0, right: 0, bottom: 0, left: 0 } });
      camera = map.cameraForBounds(bounds as LngLatBoundsLike, { padding: 0, maxZoom: 15 });
    } catch {
      try {
        map.jumpTo(original);
      } catch {
        /* ignore */
      }
      return null;
    }
    if (!camera || !camera.center || camera.zoom === undefined) {
      try {
        map.jumpTo(original);
      } catch {
        /* ignore */
      }
      return null;
    }
    let zoom = camera.zoom;
    let width = 0;
    let height = 0;
    try {
      map.jumpTo({ center: camera.center, zoom: camera.zoom, pitch, bearing });
      const [[west, south], [east, north]] = bounds;
      const points = [[west, south], [west, north], [east, south], [east, north]].map((corner) => map.project(corner as [number, number]));
      width = Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x));
      height = Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y));
      const mapWidth = map.getContainer().clientWidth || innerWidth;
      const mapHeight = map.getContainer().clientHeight || innerHeight;
      const availableW = Math.max(80, mapWidth - insets.left - insets.right);
      const availableH = Math.max(80, mapHeight - insets.top - insets.bottom);
      /* Floor keeps a bad measurement from zooming out to the whole country. */
      const scale = Math.max(0.12, Math.min(1, availableW / Math.max(1, width), availableH / Math.max(1, height)) * 0.92);
      zoom = Math.min(15, camera.zoom + Math.log2(scale));
      const zoomScale = Math.pow(2, zoom - camera.zoom);
      width *= zoomScale;
      height *= zoomScale;
    } catch {
      /* keep the unscaled zoom */
    }
    try {
      map.jumpTo(original);
    } catch {
      /* ignore */
    }
    return { center: camera.center, zoom, width, height };
  }

  function flyRoute(route: RouteModel | null): void {
    const map = getMap();
    if (!map || !route) return;
    const layout = getLayout();
    const appHeight = layout.appHeight || innerHeight;
    const box = map.getContainer().getBoundingClientRect();
    const bounds = routeBounds(route);
    const pitch = map.getPitch();
    const bearing = map.getBearing();
    let insets: Padding;
    if (layout.wide) {
      /* Wide directions frame the route in whichever free rectangle (right of the
         panel or below it) is larger, clear of the right controls and legend. */
      const panels = ['#sheet', '.dir-top', '#pane']
        .map((selector) => measure(selector))
        .filter((rect): rect is DOMRect => rect !== null);
      const panelRight = panels.reduce((right, rect) => Math.max(right, rect.right - box.left), 0);
      const panelBottom = panels.reduce((bottom, rect) => Math.max(bottom, rect.bottom - box.top), 0);
      const stack = measure('.ctrl-stack');
      const stackInset = stack ? Math.round(box.right - stack.left + 24) : 24;
      const legend = measure('.legend');
      const clearLegend = (left: number, top: number, right: number, bottom: number) => {
        if (!legend) return top;
        const overlaps =
          legend.left - box.left < right &&
          legend.right - box.left > left &&
          legend.top - box.top < bottom &&
          legend.bottom - box.top > top;
        return overlaps ? Math.max(top, Math.round(legend.bottom - box.top + 24)) : top;
      };
      const stripRight = box.width - stackInset;
      const stripLeft = panelRight + 24;
      const strip = {
        left: stripLeft,
        top: clearLegend(stripLeft, 24, stripRight, box.height - 24),
        right: stripRight,
        bottom: box.height - 24,
      };
      const belowRight = box.width - stackInset;
      const below = {
        left: 24,
        top: clearLegend(24, panelBottom + 24, belowRight, box.height - 24),
        right: belowRight,
        bottom: box.height - 24,
      };
      const area = (rect: { left: number; right: number; top: number; bottom: number }) =>
        Math.max(0, rect.right - rect.left) * Math.max(0, rect.bottom - rect.top);
      const rect = area(below) > area(strip) ? below : strip;
      insets = {
        top: Math.max(0, Math.round(rect.top)),
        left: Math.max(0, Math.round(rect.left)),
        right: Math.max(0, Math.round(box.width - rect.right)),
        bottom: Math.max(0, Math.round(box.height - rect.bottom)),
      };
    } else {
      const stack = measure('.ctrl-stack');
      const left = 32;
      const right = stack ? Math.round(stack.width + 24) : 34;
      /* Phone directions frame the route in the gap between header and sheet. */
      const sheet = measure('#sheet');
      const top = Math.round((layout.dirTopBottom || 160) + 24);
      const bottom = sheet ? Math.round(box.bottom - sheet.top + 24) : Math.round((layout.sheetPx || appHeight * 0.4) + 24);
      insets = { top, left, right, bottom };
    }
    const fit = fitCamera(bounds, insets, pitch, bearing);
    if (!fit) return;
    map.flyTo({ center: fit.center, zoom: fit.zoom, padding: insets, pitch, bearing, duration: 850, essential: true });
  }

  return { flyRoute, flyTo, home };
}
