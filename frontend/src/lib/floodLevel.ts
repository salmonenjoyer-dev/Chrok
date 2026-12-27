export type FloodLevel = 'loading' | 'low' | 'watch' | 'warning' | 'unknown';

/** The server keeps an answer for 15 minutes. An answer much older than that is not about now. */
const MAX_AGE_MS = 60 * 60_000;

const today = (at: number) => new Date(at + 7 * 3_600_000).toISOString().slice(0, 10);

/** Reads GET /flood/level. Anything missing, broken, old or from another day is "unknown", never "low". */
export function parseFloodLevel(json: unknown, now: number): { level: FloodLevel; madeAt: number } {
  const reply = json as { level?: unknown; made_at?: unknown } | null;
  const madeAt = typeof reply?.made_at === 'string' ? Date.parse(reply.made_at) : NaN;
  const level = reply?.level;
  if ((level !== 'low' && level !== 'watch' && level !== 'warning') || !isFresh(madeAt, now)) return { level: 'unknown', madeAt: 0 };
  return { level, madeAt };
}

/** Phnom Penh has no clock changes: UTC+7 all year. A phone clock can be a little behind the server. */
export const isFresh = (madeAt: number, now: number): boolean =>
  Number.isFinite(madeAt) && now - madeAt <= MAX_AGE_MS && madeAt - now <= MAX_AGE_MS && today(madeAt) === today(now);

/** Checks the file of estimated streets, or throws. */
export function parseRiskStreets(json: unknown): GeoJSON.FeatureCollection {
  const data = json as GeoJSON.FeatureCollection;
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features) || !data.features.length) throw new Error('no streets');
  if (!data.features.every(({ geometry }) => geometry?.type === 'LineString' || geometry?.type === 'MultiLineString')) throw new Error('not a line');
  return data;
}
