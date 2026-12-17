## ROUND 2 — review of your first pass (your work is still uncommitted here; keep everything not listed below)
Reviewer verdict: back-button history, the SW 5xx fallback, the document title and the 16 tests are accepted. Fix these two things:
R1. Retry only works once. App.tsx retries with `import('./pages/MapPage/MapPage?retry=1')` behind @ts-expect-error: attempt 2+ reuses the
    same URL, which the browser's module map has already cached as failed, so a second failure is permanent. It also ships a duplicate
    MapPage chunk. Replace the whole retry mechanism with the simplest correct thing: "Try again" calls `location.reload()`. Delete
    loadMap/mapAttempt/setMapPage, the onRetry prop and the ?retry import — go back to the single module-level
    `lazy(() => import('./pages/MapPage/MapPage')...)`. The ErrorBoundary keeps its UI. Update the chunk-failure smoke test: abort the
    MapPage chunk once (route with times: 1), expect the error card, click Try again, expect .chk-marker after the reload.
    Confirm the build emits exactly ONE MapPage-*.js.
R2. The error and loading screens sit inside the browser's default 8px body margin (tokens/base CSS isn't loaded yet), showing a white frame —
    very visible on the dark loading screen. Make .chk-status cover the viewport edge to edge (e.g. position:fixed; inset:0, or a
    body{margin:0} rule inside SHELL_CSS). Re-shoot the 8 shots and LOOK at them: no frame at the edges.
Run typecheck, build, smoke tests, then report R1/R2 with evidence.
