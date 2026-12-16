import type { CSSProperties } from 'react';
import maplibreCss from 'maplibre-gl/dist/maplibre-gl.css?inline';
import tokensCss from '../../styles/tokens.css?inline';
import baseCss from '../../styles/base.css?inline';
import chromeCss from '../../styles/chrome.css?inline';
import panelsCss from '../../styles/panels.css?inline';
import navCss from '../../styles/nav.css?inline';
import responsiveCss from '../../styles/responsive.css?inline';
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
import { VehicleChips } from './components/VehicleChips';
import { useDashboard } from './useDashboard';
import { ViewProvider } from './ViewContext';

/** The signed-in app: a full-bleed 3D flood map with glass controls and a clearance dock. */
export function MapPage() {
  const dash = useDashboard();

  const { state, commands, sheet, viewport } = dash;
  const { view } = state;
  const searching = view === 'search';
  const navigating = view === 'nav';

  const appStyle = {
    ...viewport.cssVars,
    ...(sheet.sheetPx ? { '--sheetH': `${sheet.sheetPx}px` } : {}),
  } as CSSProperties;

  return (
    <ViewProvider value={dash.viewContext}>
      {/* The login page has its own stylesheet with clashing rules, so each page owns its CSS while mounted. */}
      <style>{[maplibreCss, tokensCss, baseCss, chromeCss, panelsCss, responsiveCss, navCss].join('\n')}</style>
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

        <VehicleChips vehicle={state.vehicle} hidden={view !== 'explore'} onSelect={commands.selectVehicle} />

        <MapControls
          state={state}
          mapFailed={dash.mapFailed}
          onToggleLayerPanel={commands.toggleLayerPanel}
          onToggleLayer={commands.toggleLayer}
          onResetCompass={commands.resetCompass}
          onLocate={commands.locate}
        />

        <div className={`sheet glass${sheet.dragging ? ' drag' : ''}`} id="sheet" hidden={searching || navigating}>
          <div className="handle" id="handle" {...sheet.handleProps}>
            <span className="handle-bar" aria-hidden="true" />
          </div>
          <div className="pane glass" id="pane">
            {view === 'explore' && (
              <ClearancePanel
                state={state}
                onSelectStep={(step) => commands.selectStep(step, false)}
                onStart={() => commands.startNavigation()}
                onReport={commands.reportFlood}
              />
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
          {view === 'explore' && (
            <NearbyCard
              category={state.cat}
              installAvailable={dash.installAvailable}
              onSelectCategory={commands.selectCategory}
              onOpen={commands.openPlace}
              onInstall={commands.install}
            />
          )}
        </div>

        <NavHud state={state} nav={dash.nav} tick={dash.navTick} onExit={commands.exitNavigation} onRecenter={commands.recenter} />
        <Toast message={dash.toast.message} hidden={dash.toast.hidden} visible={dash.toast.visible} />
      </div>
    </ViewProvider>
  );
}
