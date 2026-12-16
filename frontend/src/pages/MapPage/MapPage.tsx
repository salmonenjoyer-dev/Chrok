import { useEffect, useRef, type CSSProperties } from 'react';
import maplibreCss from 'maplibre-gl/dist/maplibre-gl.css?inline';
import tokensCss from '../../styles/tokens.css?inline';
import baseCss from '../../styles/base.css?inline';
import chromeCss from '../../styles/chrome.css?inline';
import panelsCss from '../../styles/panels.css?inline';
import navCss from '../../styles/nav.css?inline';
import responsiveCss from '../../styles/responsive.css?inline';
import tourCss from '../../styles/tour.css?inline';
import { STORM_TINT } from '../../lib/floodRisk';
import { ClearancePanel } from './components/ClearancePanel';
import { DirectionsPanel } from './components/DirectionsPanel';
import { MapControls } from './components/MapControls';
import { NavHud } from './components/NavHud';
import { NearbyCard } from './components/NearbyCard';
import { PlacePanel } from './components/PlacePanel';
import { SearchResults } from './components/SearchResults';
import { Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import { Tour } from './components/Tour';
import { VehicleChips } from './components/VehicleChips';
import { useDashboard } from './useDashboard';
import { ViewProvider } from './ViewContext';

/** The signed-in app: a full-bleed 3D flood map with glass controls and a clearance dock. */
export function MapPage() {
  const dash = useDashboard();

  const { state, commands, sheet, viewport } = dash;
  const { view } = state;
  const { copy } = dash.viewContext;
  const searching = view === 'search';
  const navigating = view === 'nav';
  const sheetRef = useRef<HTMLDivElement>(null);

  /* The route card always starts collapsed when explore is entered. */
  useEffect(() => {
    if (state.view === 'explore') sheet.setExpanded(false);
  }, [state.view, sheet.setExpanded]);

  /* Explore sizes the sheet to its floating pieces; feed that height back to map padding and CSS vars. */
  useEffect(() => {
    const element = sheetRef.current;
    if (!element || state.view !== 'explore') return undefined;
    const report = () => sheet.setMeasuredHeight(element.getBoundingClientRect().height);
    report();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(report);
    observer.observe(element);
    return () => observer.disconnect();
  }, [state.view, sheet.setMeasuredHeight]);

  const appStyle = {
    ...viewport.cssVars,
    ...(sheet.sheetPx ? { '--sheetH': `${sheet.sheetPx}px` } : {}),
  } as CSSProperties;

  return (
    <ViewProvider value={dash.viewContext}>
      {/* The login page has its own stylesheet with clashing rules, so each page owns its CSS while mounted. */}
      <style>{[maplibreCss, tokensCss, baseCss, chromeCss, panelsCss, responsiveCss, navCss, tourCss].join('\n')}</style>
      <div
        className={`app${navigating ? ' nav-mode' : ''}`}
        id="app"
        ref={dash.appRef}
        style={appStyle}
        data-drawer={state.drawerOpen ? 'open' : 'closed'}
        data-view={view}
      >
        <div
          id="map"
          ref={dash.mapElementRef}
          role="application"
          aria-label={dash.viewContext.copy.mapAria}
        />
        <div id="stormTint" aria-hidden="true" style={{ opacity: STORM_TINT[state.T] }} />

        <TopBar
          state={state}
          isDark={dash.theme.isDark}
          topRef={dash.topRef}
          dirTopRef={dash.dirTopRef}
          searchRef={dash.searchRef}
          profileButtonRef={dash.profileButtonRef}
          accountOpen={dash.accountOpen}
          onBack={commands.back}
          onSearchFocus={commands.searchFocused}
          onQueryChange={commands.setQuery}
          onToggleLanguage={commands.toggleLanguage}
          onToggleTheme={commands.toggleTheme}
          onToggleLayerPanel={commands.toggleLayerPanel}
          onToggleAccount={commands.toggleAccountMenu}
          onCloseAccount={() => commands.closeAccountMenu(false)}
          onLogout={commands.logout}
          onSelectMode={commands.selectMode}
          onEditDestination={commands.openDestinationSearch}
        />

        <SearchResults
          open={searching}
          query={state.query}
          purpose={state.searchPurpose}
          onOpen={state.searchPurpose === 'destination' ? commands.openDirections : commands.openPlace}
        />

        <VehicleChips
          vehicle={state.vehicle}
          hidden={view !== 'explore'}
          onSelect={commands.selectVehicle}
          onShelter={commands.goToNearestShelter}
        />

        <MapControls
          state={state}
          mapFailed={dash.mapFailed}
          onToggleLayerPanel={commands.toggleLayerPanel}
          onToggleLayer={commands.toggleLayer}
          onResetCompass={commands.resetCompass}
          onLocate={commands.locate}
          onReport={commands.reportFlood}
        />

        <div
          className={`sheet glass${sheet.dragging ? ' drag' : ''}`}
          id="sheet"
          ref={sheetRef}
          hidden={searching || navigating}
          data-open={sheet.expanded ? 'true' : 'false'}
        >
          <button
            className="handle"
            id="handle"
            type="button"
            aria-label={view === 'explore' && sheet.expanded ? copy.collapse : copy.expand}
            aria-expanded={view === 'explore' ? sheet.expanded : undefined}
            aria-controls={view === 'explore' ? 'routeCard' : undefined}
            {...sheet.handleProps}
          >
            <span className="handle-bar" aria-hidden="true" />
          </button>
          <div className="pane glass" id="pane">
            {view === 'explore' && (
              <ClearancePanel
                state={state}
                open={sheet.expanded}
                onToggle={sheet.toggleExpanded}
                onSelectStep={(step) => commands.selectStep(step, false)}
                onStart={() => commands.startNavigation()}
                onReport={commands.reportFlood}
              >
                <NearbyCard
                  category={state.cat}
                  installAvailable={dash.installAvailable}
                  defaultOpen
                  onSelectCategory={commands.selectCategory}
                  onOpen={commands.openPlace}
                  onInstall={commands.install}
                />
              </ClearancePanel>
            )}
            {view === 'place' && state.cur && (
              <PlacePanel
                target={state.cur}
                saved={state.saved}
                alertsOn={state.alertsOn}
                onDirections={() => commands.openDirections()}
                onStart={commands.startFromPlace}
                onSave={commands.toggleSaved}
                onAlert={commands.toggleAlert}
                onShare={commands.share}
                onSelectStep={(step) => commands.selectStep(step, false)}
              />
            )}
            {view === 'dir' && state.R && (
              <DirectionsPanel
                route={state.R}
                selected={state.sel}
                onSelectRoute={commands.selectRoute}
                onSelectStep={(step) => commands.selectStep(step, false)}
                onStart={() => commands.startNavigation()}
              />
            )}
          </div>
        </div>

        <NavHud state={state} nav={dash.nav} tick={dash.navTick} onExit={commands.exitNavigation} onRecenter={commands.recenter} />
        <Toast message={dash.toast.message} hidden={dash.toast.hidden} visible={dash.toast.visible} />
        <Tour />
      </div>
    </ViewProvider>
  );
}
