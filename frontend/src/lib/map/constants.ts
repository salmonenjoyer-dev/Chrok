import { HOME } from '../../data/places';
import type { LatLng } from '../../types';

export type ThemeName = 'light' | 'dark';

/* OpenFreeMap is keyless: Liberty (light, 3D buildings included) and Dark. */
export const MAP_STYLES: Record<ThemeName, string> = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

export const MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors · <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>';

/* MapLibre order: [lng, lat] */
const HOME_CENTER: [number, number] = [HOME[1], HOME[0]];
export const MAP_BOUNDS: [[number, number], [number, number]] = [[104.7, 11.4], [105.15, 11.72]];
/* MapLibre's 512px tiles make 14.2 too tight to keep nearby shelters in view on phones. */
export const HOME_CAMERA = { center: HOME_CENTER, zoom: 13.0, pitch: 0, bearing: 0 };
export const BUILDING_PITCH = 52;
export const NAVIGATION_ZOOM = 16.2;

/* Radar uses [lat, lng] bounds and [lng, lat] image corners. */
export const RADAR_BOUNDS: [LatLng, LatLng] = [[11.48, 104.85], [11.64, 105.0]];
export const RADAR_COORDS: [[number, number], [number, number], [number, number], [number, number]] = [
  [104.85, 11.64],
  [105.0, 11.64],
  [105.0, 11.48],
  [104.85, 11.48],
];
export const RADAR_OPACITY = [0.24, 0.34, 0.45, 0.58];

export const emptyFeatureCollection = (): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: [] });

export function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}
