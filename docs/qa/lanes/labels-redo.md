## REDO — read this first, it overrides the order above
A previous run of this lane spent 40 minutes chasing item 5 (the console error) and shipped no code. Do NOT repeat that.
Work strictly in this order, and run typecheck + smoke tests after each group:
  Group 1 (core, most important): items 1, 2, 3 — priority z-order, declutter, obstacle hiding.
  Group 2: item 4 — route bubbles placed in the visible unobstructed map area.
  Group 3: item 6 below (badge contrast) and items 7–10 below.
  Group 4, time-boxed to 10 minutes total: item 5. Earlier evidence suggests the "Expected value to be of type number, but found null" error
  comes from the third-party OpenFreeMap basemap style, not our layers. Check ONLY our own layers (temporarily disable each of
  flood/traffic/route in code and see if the error persists). If it persists with ours off, it's the basemap: write that in your report and stop.
  Do not download or patch the basemap style.

Additional items:
7. Marker accessible names: every marker currently reads "Map marker". Each gets its real name: depth badges "<place name>, <n> cm, <level>",
   pins "<place name>", route bubbles "<label>, <n> min". (Names come from env.nameOf / existing copy — no new i18n keys.)
8. Route bubbles: exactly one keyboard Tab stop per route (today there are duplicates — the marker wrapper and the inner <button> are both
   focusable; make only one focusable).
9. Tap targets: pins and depth badges are 28–32px. Give each a >= 44x44 hit area (transparent padding or ::before) without changing the
   visible size. Declutter compares the VISIBLE rects, not the hit areas.
10. Map label text minimum 12px (route bubble <small> is under 12 today).
Also from the QA swarm: overlapping markers at Phsar Depo hid the depth and opened the wrong card — after declutter, check that clicking
the visible marker opens that marker's own card.
## Additional required item for this lane
6. Sunlight contrast: in LIGHT mode the depth badges measure watch 6.85:1 (--warn-ink on --warn-soft) and avoid 5.51:1 (--danger-ink on
   --danger-soft); target >= 7:1. Fix in base.css with badge-only colours (e.g. darker ink on the same soft fill, still clearly amber/red), keep
   dark mode (already 8.31 / 7.59) >= 7. Verify with ux.spec.mjs "sunlight contrast" tests.
