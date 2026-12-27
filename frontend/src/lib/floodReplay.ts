import { REPLAY_MINUTES } from './floodSim';
import type { LatLng } from '../types';

/**
 * The computer replay of 3 July 2023: the water depth on each street over time.
 * The file holds [line, cm] pairs. A line is lng,lat in 1e-5 degrees, the first point absolute and then steps.
 */
export interface ReplayStreet {
  /** Absolute lng,lat pairs in 1e-5 degrees. */
  line: number[];
  /** [west, south, east, north], same unit. */
  box: [number, number, number, number];
  /** One depth for each of REPLAY_MINUTES, or null when the street stays dry. */
  cm: number[] | null;
}

export interface Replay {
  streets: ReplayStreet[];
}

/** Farther than this from every street, the replay has nothing to say. */
const NEAR_M = 60;
/** Shallower than this is not drawn. */
export const REPLAY_WET_CM = 5;
const UNIT = 1e-5;
const UNIT_M = 1.11195;

const isNumbers = (value: unknown): value is number[] => Array.isArray(value) && value.every(Number.isFinite);

/** Throws on a bad file, so a broken one is never read as "no water". */
export function parseReplay(json: unknown): Replay {
  const file = json as { minutes?: unknown; streets?: unknown } | null;
  const minutes = file?.minutes;
  if (!isNumbers(minutes) || minutes.join() !== REPLAY_MINUTES.join()) throw new Error('replay: wrong minutes');
  if (!Array.isArray(file?.streets) || !file.streets.length) throw new Error('replay: no streets');
  const streets = file.streets.map((entry: unknown): ReplayStreet => {
    const [steps, cm] = Array.isArray(entry) ? entry : [];
    if (!isNumbers(steps) || steps.length < 4 || steps.length % 2) throw new Error('replay: bad line');
    if (cm !== 0 && !(isNumbers(cm) && cm.length === REPLAY_MINUTES.length)) throw new Error('replay: bad depths');
    const line = steps.slice();
    const box: ReplayStreet['box'] = [line[0], line[1], line[0], line[1]];
    for (let i = 2; i < line.length; i += 2) {
      line[i] += line[i - 2];
      line[i + 1] += line[i - 1];
      box[0] = Math.min(box[0], line[i]);
      box[1] = Math.min(box[1], line[i + 1]);
      box[2] = Math.max(box[2], line[i]);
      box[3] = Math.max(box[3], line[i + 1]);
    }
    return { line, box, cm: cm === 0 ? null : cm };
  });
  return { streets };
}

/** The depth on the nearest street within 60 m. Null when none is that near: that is "not known", never 0. */
export function replayDepthAt(replay: Replay, [lat, lng]: LatLng, step: number): number | null {
  const sx = UNIT_M * Math.cos((lat * Math.PI) / 180);
  const x = lng / UNIT;
  const y = lat / UNIT;
  let best = NEAR_M * NEAR_M;
  let found: ReplayStreet | null = null;
  for (const street of replay.streets) {
    const [w, s, e, n] = street.box;
    /* A street whose box is farther than the best one cannot win. */
    const bx = Math.max(w - x, 0, x - e) * sx;
    const by = Math.max(s - y, 0, y - n) * UNIT_M;
    if (bx * bx + by * by > best) continue;
    const { line } = street;
    for (let i = 2; i < line.length; i += 2) {
      const ax = (line[i - 2] - x) * sx;
      const ay = (line[i - 1] - y) * UNIT_M;
      const dx = (line[i] - x) * sx - ax;
      const dy = (line[i + 1] - y) * UNIT_M - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      const d = (ax + t * dx) ** 2 + (ay + t * dy) ** 2;
      if (d <= best) {
        best = d;
        found = street;
      }
    }
  }
  if (!found) return null;
  return found.cm?.[step] ?? 0;
}

/** Only the streets that get wet at some time. The props c0..c10 are the depths, so a new time needs no new data. */
export function replayGeoJSON(replay: Replay): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  const features: GeoJSON.Feature<GeoJSON.LineString>[] = [];
  for (const { line, cm } of replay.streets) {
    if (!cm?.some((depth) => depth >= REPLAY_WET_CM)) continue;
    const coordinates: number[][] = [];
    for (let i = 0; i < line.length; i += 2) coordinates.push([line[i] / 1e5, line[i + 1] / 1e5]);
    features.push({
      type: 'Feature',
      properties: Object.fromEntries(cm.map((depth, step) => [`c${step}`, depth])),
      geometry: { type: 'LineString', coordinates },
    });
  }
  return { type: 'FeatureCollection', features };
}
