import { parseAreas, type AreaFile } from '../lib/areas';
import { parseRiskStreets } from '../lib/floodLevel';
import { parseReplay, type Replay } from '../lib/floodReplay';
import { parseReportedStreets, type Reports } from '../lib/reportedStreets';

/** Map files that ship with the app. Not under `/flood/`: the service worker treats that path as an API call. */
const mapDataUrl = (file: string) => `${import.meta.env.BASE_URL}map-data/${file}.geojson`;

async function fetchMapData(file: string): Promise<unknown> {
  const response = await fetch(mapDataUrl(file));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** A missing or broken file is "failed", never an empty list. */
export async function loadReports(): Promise<Reports> {
  try {
    return parseReportedStreets(await fetchMapData('flooded-streets'));
  } catch (error) {
    console.warn('[Chrok] flood reports could not load:', error instanceof Error ? error.message : error);
    return { status: 'failed' };
  }
}

export async function loadAreas(file: 'districts' | 'lost-water'): Promise<AreaFile> {
  try {
    return { status: 'ok', data: parseAreas(await fetchMapData(file)) };
  } catch (error) {
    console.warn(`[Chrok] ${file} could not load:`, error instanceof Error ? error.message : error);
    return { status: 'failed' };
  }
}

/** The streets the model ranks high. */
export async function loadRiskStreets(): Promise<AreaFile> {
  try {
    return { status: 'ok', data: parseRiskStreets(await fetchMapData('flood-risk')) };
  } catch (error) {
    console.warn('[Chrok] estimated streets could not load:', error instanceof Error ? error.message : error);
    return { status: 'failed' };
  }
}

/** The 3 July 2023 replay. It throws, so a failed load can be tried again. */
export async function loadReplay(): Promise<Replay> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}map-data/flood-replay-2023-07-03.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return parseReplay(await response.json());
  } catch (error) {
    console.warn('[Chrok] flood replay could not load:', error instanceof Error ? error.message : error);
    throw error;
  }
}
