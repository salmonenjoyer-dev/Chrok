import { useEffect, useState } from 'react';

export const SCREENS = ['login', 'register', 'forgot', 'verify-email', 'verify-phone', 'reset'] as const;
export type ScreenName = (typeof SCREENS)[number];

const fromHash = (): ScreenName | null => {
  const name = location.hash.slice(1);
  return (SCREENS as readonly string[]).includes(name) ? (name as ScreenName) : null;
};

/** Hash router: one screen at a time, with focus moved to its heading. */
export function useAuthScreen(titles: Record<ScreenName, string>): ScreenName {
  const [screen, setScreen] = useState<ScreenName>(fromHash() ?? 'login');

  useEffect(() => {
    const route = () => {
      const name = fromHash();
      if (name) setScreen(name);
      else location.hash = 'login';
    };
    addEventListener('hashchange', route);
    route();
    return () => removeEventListener('hashchange', route);
  }, []);

  useEffect(() => {
    document.title = `${titles[screen]} · Chrok`;
    const frame = requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-screen="${screen}"] h1, [data-screen="${screen}"] h2`)?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [screen, titles]);

  return screen;
}
