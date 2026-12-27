import { useEffect, useState } from 'react';
import { isFresh, parseFloodLevel, type FloodLevel } from '../lib/floodLevel';
import { fetchFloodLevel, startVisibilityPolling } from '../services/apiClient';

const REFRESH_MS = 5 * 60_000;

/** Today's flood level for the whole city. A good answer stays while it is fresh, even when the next request fails. */
export function useFloodLevel(): FloodLevel {
  const [level, setLevel] = useState<FloodLevel>('loading');

  useEffect(() => {
    let active = true;
    let kept: { level: FloodLevel; madeAt: number } = { level: 'unknown', madeAt: 0 };
    const load = () => {
      void fetchFloodLevel().then((reply) => {
        if (!active) return;
        const next = parseFloodLevel(reply, Date.now());
        if (next.level !== 'unknown' || !isFresh(kept.madeAt, Date.now())) kept = next;
        setLevel(kept.level);
      });
    };
    const stop = startVisibilityPolling(load, REFRESH_MS);
    window.addEventListener('online', load);
    return () => {
      active = false;
      stop();
      window.removeEventListener('online', load);
    };
  }, []);

  return level;
}
