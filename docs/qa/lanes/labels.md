# Lane B — map labels and decluttering (port 4192)
Owns: frontend/src/lib/map/markers.ts, frontend/src/lib/map/scene.ts, frontend/src/lib/map/routeLayer.ts, frontend/src/lib/map/floodLayer.ts,
frontend/src/lib/map/traffic.ts, frontend/src/styles/base.css (marker/label rules only).

Problem: water depth is the product's core reading, yet place/shelter pins (z 320+/340+) are drawn ON TOP of depth badges (z 200+) — e.g. a "7 cm"
badge hidden under an orange pin. Route time bubbles ("19 min · Dry") get clipped at the screen edge or sit under panels. Markers half-hidden under
floating UI peek out.

Required outcome:
1. Priority, highest first: destination flag > rider dot > route bubbles > flood depth badges > shelter pins > place pins. Set z accordingly.
2. Declutter in markers.ts updateVisibility (already runs on move/resize — also make it run after each draw and on zoom/rotate/pitch end):
   walk markers in priority order; hide any marker whose rect (inflated 4px) overlaps an already-visible higher-or-equal-priority marker.
   Hidden = visibility:hidden + aria-hidden, restored when clear. Keep it O(n^2) simple (n is small) — no spatial index.
3. Obstacles: a marker that overlaps ANY floating UI is hidden: .top, #chips, #ctrlStack, .legend (its open card too), .dir-top, #sheet / dock card,
   .attr, .navtop, .navbot. Generalise the existing obstacle list; don't special-case per view more than needed.
4. Route bubbles: anchor each at a point ON its own route that is inside the visible, unobstructed map area (map rect minus the obstacle rects above,
   with 12px margin). Prefer the point nearest the middle of the route's visible portion. If both bubbles would overlap, move the second along its
   route until clear. Recompute on map moveend and sheet resize. A bubble must never be clipped by the viewport edge.
5. A console error repeats on load: "Expected value to be of type number, but found null instead." (MapLibre expression). Find which of our layers
   causes it (flood/traffic/route/buildings — buildings.ts is not yours; if it's there, report it) and fix with a coalesce/default.
Acceptance: phone/laptop/iPad explore + directions shots: no badge covered by a pin, no bubble clipped or under a panel, no marker half under UI.
Add a state `zoomOut` to shots.spec.mjs (explore, then map zoom out 1.5 levels via page.mouse.wheel over the map centre) to show decluttering.
