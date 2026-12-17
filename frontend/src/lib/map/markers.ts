import maplibregl, { type Map as MapLibreMap, type Marker } from 'maplibre-gl';
import type { LatLng } from '../../types';

export interface MarkerOptions {
  title?: string;
  click?: () => void;
  z?: number;
  offset?: [number, number];
  /** Route to keep this marker on, inside the visible unobstructed map. */
  along?: LatLng[];
}

interface Entry {
  marker: Marker;
  z: number;
  along?: LatLng[];
}

type Box = { left: number; right: number; top: number; bottom: number };

/* Visible pieces only: .top and .navtop are transparent wrappers wider than what they show. */
const OBSTACLES = '.topbar > *, .profile-menu, #chips, #ctrlStack, #legend, .dir-top, .dock, .attr, .navtop > *, .navbot';
const EDGE = 12;

const overlaps = (a: Box, b: Box, pad = 0): boolean =>
  a.right + pad > b.left && a.left - pad < b.right && a.bottom + pad > b.top && a.top - pad < b.bottom;

/** DOM markers (flood labels, pins, route bubbles, the rider). Higher z wins on overlap. */
export function createMarkerManager(getMap: () => MapLibreMap | null) {
  let entries: Entry[] = [];
  let listened: MapLibreMap | null = null;
  let frame = 0;
  let replace = false;

  /* The visible face of a marker, not its (larger) hit area. */
  const faceOf = (entry: Entry): Box => (entry.marker.getElement().firstElementChild || entry.marker.getElement()).getBoundingClientRect();

  function obstacleBoxes(): Box[] {
    const explore = document.getElementById('app')?.dataset.view === 'explore';
    const sheet = explore ? '.sheet .forecast-pill, .sheet .route-card' : '#sheet';
    return [...document.querySelectorAll<HTMLElement>(`${OBSTACLES}, ${sheet}`)]
      .map((element) => element.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0);
  }

  /* Put each route bubble on its own route, inside the visible unobstructed map,
     nearest the middle of the route's visible part and clear of earlier bubbles
     and of the markers that outrank it (rider, destination), which would hide it. */
  function placeBubbles(map: MapLibreMap, obstacles: Box[]): void {
    const view = map.getContainer().getBoundingClientRect();
    const placed: Box[] = [];
    entries.forEach((entry) => {
      const { along } = entry;
      if (!along || along.length < 2) return;
      const above = entries.filter((other) => !other.along && other.z > entry.z).map(faceOf);
      const face = faceOf(entry);
      const w = face.right - face.left;
      const h = face.bottom - face.top;
      if (!w || !h) return;
      const offset = entry.marker.getOffset();
      const lens = [0];
      for (let i = 1; i < along.length; i += 1) {
        lens.push(lens[i - 1] + Math.hypot(along[i][0] - along[i - 1][0], along[i][1] - along[i - 1][1]));
      }
      const total = lens[lens.length - 1] || 1;
      const samples = 120;
      const points: { ll: LatLng; box: Box; inView: boolean; ok: boolean; loose: boolean }[] = [];
      for (let n = 0, i = 1; n <= samples; n += 1) {
        const at = (total * n) / samples;
        while (i < along.length - 1 && lens[i] < at) i += 1;
        const k = Math.max(0, Math.min(1, (at - lens[i - 1]) / (lens[i] - lens[i - 1] || 1)));
        const ll: LatLng = [along[i - 1][0] + (along[i][0] - along[i - 1][0]) * k, along[i - 1][1] + (along[i][1] - along[i - 1][1]) * k];
        const pt = map.project([ll[1], ll[0]]);
        const cx = view.left + pt.x + offset.x;
        const cy = view.top + pt.y + offset.y;
        const box = { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 };
        const inView = box.left >= view.left + EDGE && box.right <= view.right - EDGE && box.top >= view.top + EDGE && box.bottom <= view.bottom - EDGE;
        const clear = inView && !placed.some((o) => overlaps(box, o, 4)) && !above.some((o) => overlaps(box, o, 4));
        const ok = clear && !obstacles.some((o) => overlaps(box, o, EDGE));
        /* Short phone maps leave no spot with the full margin: touching-free is the next best. */
        const loose = clear && !obstacles.some((o) => overlaps(box, o));
        points.push({ ll, box, inView, ok, loose });
      }
      const visible = points.map((p, n) => (p.inView ? n : -1)).filter((n) => n >= 0);
      const middle = visible.length ? visible[Math.floor(visible.length / 2)] : Math.floor(samples / 2);
      const pool = points.map((p, n) => ({ p, n })).filter(({ p }) => p.ok);
      const fallback = points.map((p, n) => ({ p, n })).filter(({ p }) => p.inView);
      const loosePool = points.map((p, n) => ({ p, n })).filter(({ p }) => p.loose);
      const choices = pool.length ? pool : loosePool.length ? loosePool : fallback.length ? fallback : points.map((p, n) => ({ p, n }));
      const best = choices.reduce((a, b) => (Math.abs(b.n - middle) < Math.abs(a.n - middle) ? b : a));
      entry.marker.setLngLat([best.p.ll[1], best.p.ll[0]]);
      placed.push(best.p.box);
    });
  }

  /* Highest priority first: a marker hides when floating UI or an already-shown
     marker sits on its visible face. */
  function updateVisibility(bubbles = false): void {
    frame = 0;
    const map = getMap();
    const obstacles = obstacleBoxes();
    const view = map?.getContainer().getBoundingClientRect();
    if (bubbles && map) placeBubbles(map, obstacles);
    const shown: Box[] = [];
    [...entries]
      .sort((a, b) => b.z - a.z)
      .forEach((entry) => {
        const element = entry.marker.getElement();
        const rect = faceOf(entry);
        if (rect.right === rect.left || rect.bottom === rect.top) return;
        const cut = Boolean(view && (rect.left < view.left || rect.right > view.right || rect.top < view.top || rect.bottom > view.bottom));
        const hidden = cut || obstacles.some((o) => overlaps(rect, o)) || shown.some((o) => overlaps(rect, o, 4));
        if (!hidden) shown.push(rect);
        element.style.visibility = hidden ? 'hidden' : '';
        if (hidden) element.setAttribute('aria-hidden', 'true');
        else element.removeAttribute('aria-hidden');
      });
  }

  /* A pending frame keeps any re-place request made while it waits (moveend often lands right after a move). */
  function schedule(bubbles = false): void {
    replace ||= bubbles;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      const again = replace;
      replace = false;
      updateVisibility(again);
    });
  }

  function listen(map: MapLibreMap): void {
    if (listened === map) return;
    listened = map;
    map.on('move', () => schedule());
    map.on('moveend', () => schedule(true));
    map.on('resize', () => schedule(true));
  }

  function add(latLng: LatLng, html: string, options: MarkerOptions = {}): Marker | null {
    const map = getMap();
    if (!map) return null;
    const element = document.createElement('div');
    element.className = 'chk-marker';
    element.innerHTML = html;
    const { click } = options;
    /* A marker that wraps its own button (route bubbles) keeps that button as
       the single keyboard stop; otherwise the wrapper is the button. */
    const inner = element.querySelector('button');
    if (click) {
      element.classList.add('hit');
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        click();
      });
      if (!inner) {
        element.tabIndex = 0;
        element.setAttribute('role', 'button');
        element.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            click();
          }
        });
      }
    } else if (options.title) {
      element.setAttribute('role', 'img');
    }
    element.style.zIndex = String(options.z || 0);
    const marker = new maplibregl.Marker({
      element,
      anchor: 'center',
      offset: options.offset || [0, 0],
      pitchAlignment: 'viewport',
      rotationAlignment: 'viewport',
    })
      .setLngLat([latLng[1], latLng[0]])
      .addTo(map);
    /* MapLibre stamps its own "Map marker" label and tab stop on the element. */
    if (inner) {
      element.removeAttribute('aria-label');
      element.removeAttribute('tabindex');
      element.removeAttribute('role');
    } else if (options.title) element.setAttribute('aria-label', options.title);
    else element.removeAttribute('aria-label');
    entries.push({ marker, z: options.z || 0, along: options.along });
    listen(map);
    schedule(true);
    return marker;
  }

  function clear(): void {
    entries.forEach(({ marker }) => {
      try {
        marker.remove();
      } catch {
        /* ignore */
      }
    });
    entries = [];
  }

  return { add, clear };
}

export type MarkerManager = ReturnType<typeof createMarkerManager>;
