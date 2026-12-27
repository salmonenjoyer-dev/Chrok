import type { Replay } from './floodReplay';

/** The flood simulation made by `backend/pipeline/simulate_flood.py`. It is not a live or a forecast flood map. */
export const SIM_STORMS_MM = [30, 60, 105] as const;
export const SIM_MINUTES = [60, 90, 120, 150, 180, 210, 240] as const;
/** The storm index after the made-up storms: the replay of 3 July 2023. */
export const SIM_REPLAY: number = SIM_STORMS_MM.length;
/** The replay runs longer. Both lists start at 60 by 30, so one index is the same minute in both. */
export const REPLAY_MINUTES = [60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360] as const;
export const minutesOf = (storm: number): readonly number[] => (storm === SIM_REPLAY ? REPLAY_MINUTES : SIM_MINUTES);
/** [west, south, east, north] */
export const SIM_BOUNDS = [104.78, 11.45, 104.97, 11.65] as const;

export interface SimPick {
  /** Index in SIM_STORMS_MM, or SIM_REPLAY. */
  storm: number;
  /** Index in minutesOf(storm). */
  step: number;
}

export type SimStatus = 'loading' | 'ok' | 'failed';

export interface FloodSim {
  status: SimStatus;
  pick: SimPick;
  /** The picture to draw, or null while there is none for this pick. An old picture never stays under a new time. */
  url: string | null;
  /** The replay, or null unless it is picked and loaded. */
  replay: Replay | null;
}

export const simUrl = ({ storm, step }: SimPick): string => `./map-data/flood-sim/${SIM_STORMS_MM[storm]}-${SIM_MINUTES[step]}.png`;
