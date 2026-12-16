/** Flood-depth levels and the colours the forecast timeline uses. */
export const FORECAST_STEPS = [0, 1, 2, 3] as const;
export const FORECAST_MINUTES = [0, 15, 30, 60] as const;

/** Per-vehicle ground clearance in cm, matched against route's max water depth. */
export const VEHICLES = [
  { key: 'moto', clearance: 12 },
  { key: 'rickshaw', clearance: 20 },
  { key: 'car', clearance: 15 },
] as const;

export type Level = 'safe' | 'watch' | 'avoid';

export const levelOf = (depthCm: number): Level => (depthCm >= 25 ? 'avoid' : depthCm >= 10 ? 'watch' : 'safe');

export const LEVEL_COLOR: Record<Level, string> = {
  safe: 'var(--dry)',
  watch: 'var(--amber)',
  avoid: 'var(--crimson)',
};

export const forecastLabel = (copy: { now: string; min: string }, step: number): string => {
  const minutes = FORECAST_MINUTES[step] ?? step * 15;
  if (minutes === 0) return copy.now;
  return minutes === 60 ? `+60 ${copy.min}` : `+${minutes}`;
};

export const STORM_COLORS = [
  'var(--brand)',
  'var(--amber)',
  'color-mix(in srgb,var(--amber) 55%,var(--crimson))',
  'var(--crimson)',
];

export const STORM_TINT = [0, 0.04, 0.08, 0.12];
