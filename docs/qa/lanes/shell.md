# Lane S — app shell and resilience (port 4195)
Owns: frontend/src/App.tsx, a NEW file frontend/src/components/ErrorBoundary.tsx, frontend/public/sw.js,
frontend/src/pages/MapPage/useDashboard.ts (history/back and document.title only — do not touch other parts),
frontend/src/pages/LoginPage/useAuthScreen.ts (title only), tests/pwa/smoke.spec.mjs (add tests).
Other lanes are editing MapPage.tsx, components/*, styles/*, i18n/* right now: do NOT edit those. Your UI is tiny and can carry its own
inline styles using the CSS variables from tokens.css (var(--surface), var(--ink), var(--brand), var(--brand-on), var(--font)).
This lane changes behaviour more than visuals; the full screenshot matrix is NOT required — take only the shots listed below.

Bugs (from a QA swarm; verify each repro first):
1. P1 — a transient failure loading the lazy MapPage chunk leaves a permanent blank screen. App.tsx has
   `lazy(() => import('./pages/MapPage/MapPage'))` inside <Suspense> with an empty dark div fallback and no error boundary.
   Fix: a small class ErrorBoundary around the Suspense. On error show, centred: "Couldn't load the map." / "Check your connection and try again."
   and a "Try again" button (en + km inline — read the language with getPreference('lang','en') from lib/platform/preferences.ts; Khmer:
   "មិនអាចផ្ទុកផែនទីបានទេ។" / "សូមពិនិត្យការតភ្ជាប់ ហើយព្យាយាមម្តងទៀត។" / "ព្យាយាមម្តងទៀត"). Retry must really re-import: rebuild the lazy
   component (a fresh `lazy(() => import(...))` created on retry) and reset the boundary — React caches a rejected lazy forever.
   The Suspense fallback shows a visible loading state (the Chrok name + "Loading map…" / "កំពុងផ្ទុកផែនទី…", role="status") instead of a
   blank #0A1322 box; respect light/dark (prefers-color-scheme and chrok-theme).
2. P2 — a 5xx on a navigation replaces the installed offline app with the raw error page. In sw.js navigationResponse, treat a
   response with status >= 500 like a network failure: serve the cached shell if present, else pass the response through.
3. P2 — the browser/Android Back button exits the app from any sheet. Use the History API: when the map view leaves 'explore'
   (place, dir, search, nav) or the layers panel opens, push one history entry (history.pushState with a small state marker; keep the URL);
   on popstate, if the app is not in explore, call the existing commands.back() (or closeLayerPanel) — the same path the Escape key uses
   (useDashboard.ts ~line 400). In-app Back buttons must not leave stray entries: when the user goes back in-app, consume the entry
   (history.back() guarded so it does not trigger a second back). At explore, Back leaves the app normally. Do not break the login flow:
   App.tsx clears the auth #hash with replaceState after sign-in.
4. P3 — document.title stays "<screen> · Chrok" after returning to the map from login. Set it to "Chrok" when the map mounts.

Tests to add to smoke.spec.mjs (keep existing ones passing):
- chunk failure: page.route the MapPage-*.js asset to abort ONCE, load './', expect the error message + "Try again", click it,
  expect a .chk-marker to appear.
- back button: open a place (click a marker pin) → page.goBack() → app is still loaded and in explore (#app[data-view="explore"]);
  open directions from a suggestion → goBack → explore; at explore, the in-app back button / Escape path still works.
- title: open #login, then Back to map → document.title === 'Chrok'.
Shots to deliver in .shots/: error screen and loading screen at 390x844 light, 390x844 dark, 1440x830 light, and Khmer 390x844.
(Use a throwaway script; the loading state can be captured by delaying the chunk route.)
