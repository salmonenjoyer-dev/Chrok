import maplibregl, { type Map as MapLibreMap, type Marker } from 'maplibre-gl';
import type { LatLng } from '../../types';

export interface MarkerOptions {
  title?: string;
  click?: () => void;
  z?: number;
  offset?: [number, number];
}

/** DOM markers (flood labels, pins, route bubbles, the rider). */
export function createMarkerManager(getMap: () => MapLibreMap | null) {
  let markers: Marker[] = [];
  let listened: MapLibreMap | null = null;
  let frame = 0;

  /* Markers should disappear behind floating bottom pieces, not peek out
     from under their edge with half a label visible. */
  function updateVisibility(): void {
    frame = 0;
    const explore = document.getElementById('app')?.dataset.view === 'explore';
    const obstacles = [...document.querySelectorAll<HTMLElement>(explore ? '.sheet .forecast-pill, .sheet .route-card' : '#sheet')]
      .map((element) => element.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0);
    markers.forEach((marker) => {
      const element = marker.getElement();
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const covered = obstacles.some(
        (o) => rect.right > o.left && rect.left < o.right && rect.bottom > o.top && rect.top < o.bottom,
      );
      element.style.visibility = covered ? 'hidden' : '';
    });
  }

  function schedule(): void {
    if (frame) return;
    frame = requestAnimationFrame(updateVisibility);
  }

  function listen(map: MapLibreMap): void {
    if (listened === map) return;
    listened = map;
    map.on('move', schedule);
    map.on('resize', schedule);
  }

  function add(latLng: LatLng, html: string, options: MarkerOptions = {}): Marker | null {
    const map = getMap();
    if (!map) return null;
    const element = document.createElement('div');
    element.className = 'chk-marker';
    element.innerHTML = html;
    if (options.title) {
      element.title = options.title;
      element.setAttribute('aria-label', options.title);
    }
    const { click } = options;
    if (click) {
      element.tabIndex = 0;
      element.setAttribute('role', 'button');
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        click();
      });
      element.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          click();
        }
      });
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
    markers.push(marker);
    listen(map);
    schedule();
    return marker;
  }

  function clear(): void {
    markers.forEach((marker) => {
      try {
        marker.remove();
      } catch {
        /* ignore */
      }
    });
    markers = [];
  }

  return { add, clear };
}

export type MarkerManager = ReturnType<typeof createMarkerManager>;
