import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { stormMessage } from '../../components/stormMessage';
import { clockText, copyFor, formatDistance, nameOf as nameInLanguage } from '../../i18n';
import { distanceMeters, pathOf } from '../../lib/geometry';
import { VEHICLES } from '../../lib/floodRisk';
import { createMapController, type MapController } from '../../lib/map/mapController';
import { getPreference, setPreference } from '../../lib/platform/preferences';
import { canInstall, promptInstall, subscribeInstall } from '../../lib/platform/pwa';
import { createRouteService } from '../../lib/routeService';
import { authService } from '../../services/authService';
import { HOME, ROUTES, nearestShelter, places, resolveRecord, spots } from '../../services/floodData';
import { useBottomSheet } from '../../hooks/useBottomSheet';
import { useTheme } from '../../hooks/useTheme';
import { useToast } from '../../hooks/useToast';
import { useViewport } from '../../hooks/useViewport';
import type { Lang, LayerName, NavRuntime, PlaceRecord, Ref, RouteKind, RouteModel, View } from '../../types';
import { createInitialState, reducer } from './state';
import type { ViewContextValue } from './ViewContext';

const DEFAULT_TARGET: Ref = { kind: 'p', i: 1 };

const isOverlayEntry = () => (history.state as { chk?: string } | null)?.chk === 'overlay';

/**
 * The dashboard's brain: state, the map controller, the bottom sheet, and every
 * user command. Components receive plain values and callbacks from here.
 */
export function useDashboard() {
  const appRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const dirTopRef = useRef<HTMLDivElement>(null);
  const mapElementRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  const routeService = useMemo(
    () => createRouteService({ home: HOME, routes: ROUTES, floodSpots: spots, resolve: resolveRecord }),
    [],
  );
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    const lang = getPreference('lang', 'en') as Lang;
    return createInitialState(lang);
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const overlayRef = useRef(false);
  const skipPopRef = useRef(0);

  const nav = useRef<NavRuntime>({ path: null, progress: 0, arrived: false });
  const mapController = useRef<MapController | null>(null);
  const pendingMapAction = useRef<(() => void) | null>(null);
  const [navTick, setNavTick] = useState(0);
  const [mapFailed, setMapFailed] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [focusSearchTick, setFocusSearchTick] = useState(0);
  const installAvailable = useSyncExternalStore(subscribeInstall, canInstall);

  const copy = copyFor(state.lang);
  const nameOf = useCallback((record: PlaceRecord) => nameInLanguage(stateRef.current.lang, record), []);
  const toast = useToast();
  const theme = useTheme();
  const themeRef = useRef(theme.theme);
  themeRef.current = theme.theme;
  const viewport = useViewport(appRef, topRef);

  const toggleDrawerRef = useRef<() => void>(() => {});
  const sheet = useBottomSheet({ appRef, wide: viewport.wide, onToggleDrawer: () => toggleDrawerRef.current() });
  sheet.trackView(state.view);

  const map = () => mapController.current;
  /** Camera moves wait for React to commit, so they measure the new layout. */
  const afterCommit = (job: () => void) => {
    pendingMapAction.current = job;
  };

  /* ---------- map lifecycle ---------- */
  useEffect(() => {
    sheet.setHeight(Math.round((appRef.current?.clientHeight || 844) * 0.465));
    const controller = createMapController({
      getState: () => stateRef.current,
      getNav: () => nav.current,
      getContainer: () => mapElementRef.current,
      getTheme: () => themeRef.current,
      copy: () => copyFor(stateRef.current.lang),
      nameOf,
      resolve: resolveRecord,
      routeService,
      getLayout: () => ({
        wide: viewport.isWide(),
        drawerOpen: stateRef.current.drawerOpen,
        drawerPx: viewport.drawerWidth(),
        sheetPx: sheet.sheetHeightRef.current,
        appHeight: appRef.current?.clientHeight ?? 0,
        dirTopBottom: dirTopRef.current?.getBoundingClientRect().bottom || 160,
      }),
      onNavProgress: () => setNavTick((tick) => tick + 1),
      onFailed: () => setMapFailed(true),
      callbacks: {
        openPlace: (ref) => commandsRef.current.openPlace(ref),
        selectRoute: (kind) => commandsRef.current.selectRoute(kind),
        userPanned: () => dispatch({ type: 'setFollow', follow: false }),
        mapClicked: () => {
          if (stateRef.current.showLay) dispatch({ type: 'closeLayerPanel' });
        },
      },
    });
    mapController.current = controller;
    controller.init();
    controller.home(true);
    document.fonts?.ready.then(() => controller.resize()).catch(() => {});
    return () => {
      controller.destroy();
      mapController.current = null;
    };
    // The controller is created once; everything it needs is read through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    map()?.syncTheme();
  }, [theme.theme]);

  useEffect(() => {
    map()?.draw();
  }, [state, theme.theme]);

  useEffect(() => {
    mapController.current?.set3D(state.lay.b3d);
  }, [state.lay.b3d]);

  useEffect(() => {
    const job = pendingMapAction.current;
    pendingMapAction.current = null;
    job?.();
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => map()?.resize());
    return () => cancelAnimationFrame(frame);
  }, [state.drawerOpen, viewport.cssVars]);

  /* ---------- document-level effects ---------- */
  useEffect(() => {
    document.title = 'Chrok';
  }, []);

  useEffect(() => {
    document.documentElement.lang = state.lang === 'km' ? 'km' : 'en';
    const label = document.querySelector('#map .map-fallback b');
    if (label) label.textContent = copy.mapUnavailable;
  }, [state.lang, copy.mapUnavailable]);

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.isDark ? '#0A1322' : '#EEF2F8');
  }, [theme.isDark]);

  useEffect(() => {
    setAccountOpen(false);
  }, [state.view, state.lang]);

  useEffect(() => {
    if (focusSearchTick > 0) searchRef.current?.focus();
  }, [focusSearchTick]);

  /* ---------- layout changes ---------- */
  const lastWide = useRef(viewport.wide);
  useEffect(() => {
    if (lastWide.current === viewport.wide) return;
    lastWide.current = viewport.wide;
    if (viewport.wide) dispatch({ type: 'setDrawer', open: true });
    sheet.setHeight(sheet.sheetHeightRef.current || 150);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewport.wide]);

  const lastAppHeight = useRef(viewport.appHeight);
  useEffect(() => {
    const nextHeight = viewport.appHeight;
    const previousHeight = lastAppHeight.current;
    lastAppHeight.current = nextHeight;
    if (!nextHeight || !previousHeight || Math.abs(nextHeight - previousHeight) < 80) return;

    /* Re-snap after rotation or another major visual-viewport change. Relying
       only on orientationchange leaves stale portrait pixels in some PWAs. */
    const frame = requestAnimationFrame(() => {
      const view = stateRef.current.view;
      if (view === 'search' || view === 'nav') return;
      if (view === 'explore') sheet.setHeight(Math.round(nextHeight * 0.465));
      else sheet.setHeight(sheet.snapPoints(view)[view === 'dir' ? ((nextHeight < 520 && !viewport.isWide()) ? 0 : 1) : 0]);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewport.appHeight]);

  /* ---------- view context for panels ---------- */
  const viewContext: ViewContextValue = useMemo(
    () => ({
      lang: state.lang,
      copy,
      step: state.T,
      mode: state.mode,
      resolve: resolveRecord,
      nameOf,
      distance: (record) => formatDistance(state.lang, distanceMeters(HOME, record.p)),
      formatMeters: (meters) => formatDistance(state.lang, meters),
      clock: (minutes) => clockText(state.lang, minutes),
      eta: (route, kind, mode = state.mode) => routeService.eta(route, kind, state.T, mode),
      maxWater: (route, kind) => routeService.maxWater(route, kind, state.T),
    }),
    [state.lang, state.T, state.mode, copy, nameOf, routeService],
  );

  /* ---------- commands ---------- */
  const snap = (view: View, index: number) => sheet.snapPoints(view)[index];
  const wideNow = () => viewport.isWide();
  /* Short landscape phones open directions on the peek snap so the controls still fit. */
  const dirSnap = () => ((appRef.current?.clientHeight ?? innerHeight) < 520 && !wideNow() ? 0 : 1);

  const commands = {
    openPlace(ref: Ref) {
      dispatch({ type: 'openPlace', ref, wide: wideNow() });
      sheet.setHeight(snap('place', 0));
      afterCommit(() => map()?.flyTo(resolveRecord(ref).p, ref.kind === 's' ? 0.8 : 1));
    },

    /** Returns the new route, or null when the destination is where you already are. */
    openDirections(target?: Ref): RouteModel | null {
      const ref = target ?? stateRef.current.cur ?? DEFAULT_TARGET;
      if (distanceMeters(HOME, resolveRecord(ref).p) < 60) {
        toast.show(copy.yourLoc);
        return null;
      }
      const route = routeService.buildRoute(ref);
      dispatch({ type: 'openDirections', ref, route, wide: wideNow() });
      /* Route cards and Start must be visible immediately on phones. */
      sheet.setHeight(snap('dir', dirSnap()));
      afterCommit(() => map()?.flyRoute(route));
      return route;
    },

    startNavigation(route: RouteModel | null = stateRef.current.R, kind: RouteKind = stateRef.current.sel) {
      /* The navigation view has nothing but the map and its own Exit button, so a
         missing map (MapLibre/WebGL failed to start) would trap the user: refuse
         to start and keep the directions controls on screen. */
      if (!map()?.init()) {
        toast.show(copy.mapUnavailable);
        return;
      }
      if (!route) return;
      nav.current = { path: pathOf(route[kind]), progress: 0, arrived: false };
      dispatch({ type: 'startNavigation' });
      afterCommit(() => map()?.beginNavigation());
    },

    startFromPlace() {
      const route = commands.openDirections();
      if (route) commands.startNavigation(route, 'dry');
    },

    exitNavigation() {
      nav.current = { path: null, progress: 0, arrived: false };
      dispatch({ type: 'exitNavigation', wide: wideNow() });
      sheet.setHeight(snap('dir', dirSnap()));
      afterCommit(() => map()?.flyRoute(stateRef.current.R));
    },

    back() {
      const { view, cur } = stateRef.current;
      if (view === 'nav') {
        commands.exitNavigation();
        return;
      }
      dispatch({ type: 'back', wide: wideNow() });
      if (view === 'dir' && cur && cur.kind !== 'p') {
        sheet.setHeight(snap('place', 0));
        return;
      }
      sheet.setHeight(snap('explore', 1));
      afterCommit(() => map()?.home());
    },

    openSearch() {
      if (stateRef.current.view === 'nav') return;
      dispatch({ type: 'enterSearch', purpose: 'place', returnTo: 'explore' });
      setFocusSearchTick((tick) => tick + 1);
    },

    openDestinationSearch() {
      const returnTo = stateRef.current.view === 'dir' ? 'dir' : 'explore';
      dispatch({ type: 'enterSearch', purpose: 'destination', returnTo });
      setFocusSearchTick((tick) => tick + 1);
    },

    setQuery: (query: string) => dispatch({ type: 'setQuery', query }),

    searchFocused() {
      if (stateRef.current.view !== 'search') {
        dispatch({ type: 'enterSearch', purpose: 'place', returnTo: 'explore' });
      }
    },

    selectStep(step: number, fromStorm: boolean) {
      dispatch({ type: 'setStep', step });
      if (fromStorm) toast.show(stormMessage(copy, step));
    },

    selectCategory(index: number) {
      dispatch({ type: 'selectCategory', index, wide: wideNow() });
      sheet.setHeight(snap('explore', 1));
    },

    selectRoute: (kind: RouteKind) => dispatch({ type: 'setRoute', kind }),
    selectMode: (mode: number) => dispatch({ type: 'setMode', mode }),
    selectVehicle(vehicle: number) {
      const current = stateRef.current;
      if (vehicle === current.vehicle) return;
      dispatch({ type: 'setVehicle', vehicle });
      if (!current.R) toast.show(copy.picksVehicleToast(copy.vehicles[vehicle], VEHICLES[vehicle].clearance));
    },
    reportFlood: () => toast.show(copy.reportNotSent),
    goToNearestShelter() {
      commands.openDirections(nearestShelter());
    },
    toggleLayer: (name: LayerName) => dispatch({ type: 'toggleLayer', name }),
    toggleLayerPanel: () => dispatch({ type: 'toggleLayerPanel' }),
    closeLayerPanel: () => dispatch({ type: 'closeLayerPanel' }),
    toggleLayersShortcut() {
      const { view } = stateRef.current;
      if (view !== 'nav' && view !== 'search') dispatch({ type: 'toggleLayerPanel' });
    },
    toggleSaved() {
      const { cur, saved } = stateRef.current;
      if (!cur) return;
      dispatch({ type: 'toggleSaved' });
      toast.show(saved[cur.kind + cur.i] ? '—' : copy.saved);
    },
    toggleAlert: () => dispatch({ type: 'toggleAlert' }),
    recenter: () => dispatch({ type: 'setFollow', follow: true }),

    toggleLanguage() {
      const next: Lang = stateRef.current.lang === 'en' ? 'km' : 'en';
      setPreference('lang', next);
      dispatch({ type: 'toggleLanguage' });
    },

    toggleDrawer() {
      dispatch({ type: 'setDrawer', open: !stateRef.current.drawerOpen });
      const { view, cur, R } = stateRef.current;
      afterCommit(() => {
        if (view === 'place' && cur) map()?.flyTo(resolveRecord(cur).p, cur.kind === 's' ? 0.8 : 1);
        else if (view === 'dir' && R) map()?.flyRoute(R);
      });
    },

    locate() {
      map()?.flyTo(HOME, 0.8);
      toast.show(`${copy.yourLoc} · ${nameOf(places[0])}`);
    },

    share() {
      const { cur } = stateRef.current;
      if (!cur) return;
      const text = `${nameOf(resolveRecord(cur))} · Chrok`;
      navigator.clipboard?.writeText(text).then(
        () => toast.show(copy.copied),
        () => toast.show(text),
      );
    },

    install: promptInstall,
    resetCompass: () => map()?.resetCompass(),
    toggleTheme: theme.toggle,
    toggleAccountMenu: () => setAccountOpen((open) => !open),
    closeAccountMenu(restoreFocus = false) {
      setAccountOpen(false);
      if (restoreFocus) queueMicrotask(() => profileButtonRef.current?.focus());
    },
    logout: () => authService.signOut(),
  };

  const commandsRef = useRef(commands);
  commandsRef.current = commands;
  toggleDrawerRef.current = commands.toggleDrawer;

  /* ---------- browser back ---------- */
  /* One history entry stands in for any open overlay (sheet view or layers panel).
     In-app closes consume it so Back at explore leaves the app normally. */
  useLayoutEffect(() => {
    const active = state.view !== 'explore' || state.showLay;
    const wasActive = overlayRef.current;
    overlayRef.current = active;
    if (active) {
      if (!isOverlayEntry()) history.pushState({ chk: 'overlay' }, '');
      return;
    }
    if (wasActive && isOverlayEntry()) {
      skipPopRef.current += 1;
      history.back();
    }
  }, [state.view, state.showLay]);

  useEffect(() => {
    const onPopState = () => {
      if (skipPopRef.current > 0) {
        skipPopRef.current -= 1;
        return;
      }
      const live = stateRef.current;
      if (live.showLay) commandsRef.current.closeLayerPanel();
      else if (live.view !== 'explore') commandsRef.current.back();
    };
    addEventListener('popstate', onPopState);
    return () => removeEventListener('popstate', onPopState);
  }, []);

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const isTyping = (element: Element | null) =>
      Boolean(element) &&
      (element!.tagName === 'INPUT' ||
        element!.tagName === 'TEXTAREA' ||
        element!.tagName === 'SELECT' ||
        (element as HTMLElement).isContentEditable);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const current = commandsRef.current;
      const live = stateRef.current;
      if (event.key === 'Escape') {
        const menu = document.getElementById('profileMenu');
        if (menu && !menu.hidden) {
          event.preventDefault();
          current.closeAccountMenu(true);
          return;
        }
        const active = document.activeElement;
        if (isTyping(active)) {
          event.preventDefault();
          (active as HTMLElement).blur();
          return;
        }
        if (live.showLay) {
          event.preventDefault();
          current.closeLayerPanel();
          return;
        }
        if (live.view !== 'explore') {
          event.preventDefault();
          current.back();
        }
        return;
      }
      if (isTyping(document.activeElement)) return;
      if (event.key === '/') {
        event.preventDefault();
        current.openSearch();
      } else if (event.key === 't' || event.key === 'T') {
        event.preventDefault();
        current.toggleTheme();
      } else if (event.key === 'l' || event.key === 'L') {
        event.preventDefault();
        current.toggleLayersShortcut();
      }
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, []);

  return {
    accountOpen,
    appRef,
    commands,
    dirTopRef,
    installAvailable,
    mapElementRef,
    mapFailed,
    nav,
    navTick,
    profileButtonRef,
    searchRef,
    sheet,
    state,
    theme,
    toast,
    topRef,
    viewContext,
    viewport,
  };
}
