import { lazy, Suspense, useEffect, useState } from 'react';
import { ErrorBoundary, MapLoading } from './components/ErrorBoundary';
import { useSession } from './hooks/useSession';
import { LoginPage } from './pages/LoginPage/LoginPage';
import { SCREENS } from './pages/LoginPage/useAuthScreen';

/* The map engine is the bulk of the bundle, so it only loads when the map opens. */
const MapPage = lazy(() => import('./pages/MapPage/MapPage').then((module) => ({ default: module.MapPage })));

/** Guests see the map straight away; only auth hashes open the login page. */
export function App() {
  const session = useSession();
  const [hash, setHash] = useState(() => location.hash.slice(1));

  useEffect(() => {
    const onHash = () => setHash(location.hash.slice(1));
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    /* Drop the login screen's #hash once the app is open. */
    if (session && location.hash) {
      history.replaceState(null, '', location.pathname + location.search);
      setHash('');
    }
  }, [session]);

  const authScreen = !session && (SCREENS as readonly string[]).includes(hash);
  if (authScreen) return <LoginPage />;
  return (
    <ErrorBoundary>
      <Suspense fallback={<MapLoading />}>
        <MapPage />
      </Suspense>
    </ErrorBoundary>
  );
}
