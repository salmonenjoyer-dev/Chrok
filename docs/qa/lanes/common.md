# Chrok field-instrument polish — shared rules for every lane

Chrok is a flood-aware routing PWA for scooter/moto riders in Phnom Penh: it shows street water depth (cm) and routes that stay dry.
Source is React + TS in frontend/src; `cd frontend && npm run build` builds into ../pwa (served as the app). You are in your own git worktree.
This is a POLISH pass on an existing design system (frontend/src/styles/tokens.css "field instrument"): keep its colours, fonts
(Inter body, Space Grotesk numbers/headings, Kantumruy Pro Khmer) and look. Do not redesign, do not add dependencies.

## Hard rules
- Edit ONLY the files your lane owns (listed in your brief). If you believe another file must change, say so in your report instead.
- Do NOT commit, push, or switch branches. Leave changes uncommitted. Changes to pwa/ build output are fine (they will be discarded).
- Smallest complete change: prefer deleting and reusing existing code/classes/hooks over new abstractions. No speculative options.
- Never cut accessibility: keep accessible names, visible keyboard focus, 44px min touch targets on phone, AA contrast in light AND dark.
- Copy: sentence case. No ALL-CAPS labels (remove text-transform:uppercase on anything you touch). English strings in i18n/en.ts must have Khmer equivalents in i18n/km.ts if you add any (only lanes that own i18n may).
- Shape rule (apply to everything you touch): floating surfaces/cards radius 16px; buttons and inputs inside them 12px; segmented tracks, segments, badges and chips are full pills (999px); standalone round icon buttons are circles. One accent: var(--brand) only for the primary action, the active/selected state and the route.
- Spacing: insets from the screen edge are 12px phone, 16px tablet (768-1279), 20px desktop (>=1280). Gaps between stacked floating pieces 8px phone, 12px otherwise.

## Verify (required — your work is reviewed against these, by screenshots, not by your report)
1. `cd frontend && npm run typecheck && npm run build` passes.
2. `cd tests/pwa && npx playwright test smoke.spec.mjs` — all tests pass. If a test encodes old behaviour your brief explicitly changes, update that test minimally and say which and why.
3. Screenshots: from tests/pwa run
   `PORT=<your port> OUT=<worktree>/.shots npx playwright test -c shots.config.mjs`
   (optionally STATES=a,b and ONLY=<regex> to iterate faster; the FULL run is required at the end). This writes
   <size>-<theme>-<lang>-<state>.png for phone 390x844, small 360x740, iPad 1180x820 and 820x1180, laptop 1440x830, dark and Khmer variants,
   states explore, exploreOpen, directions, nav, place, tour, tour3, login. Do not edit shots.spec.mjs except to add a state your brief asks for.
   LOOK at every shot for your lane's surfaces (use your image-viewing tool) and fix what is wrong before reporting: clipping, overlap,
   truncation, misalignment, contrast, Khmer wrapping.
4. Report (final message): files changed; for each acceptance criterion: met / not met + the evidence (shot name or measured px);
   anything you could not do. Be honest — an unmet item reported as met fails review.

If your tools cannot view images, still produce the full screenshot set, and back each layout criterion with measured numbers
(write a throwaway Playwright script under tests/pwa that prints getBoundingClientRect() of the relevant elements). Say which you did.
Delete throwaway scripts before reporting (keep shots.spec.mjs / shots.config.mjs and .shots/).

## Rider UX checks (part of review; run them yourself)
Riders use this one-handed, on a scooter, often in strong sun. Copy ux.spec.mjs + ux.config.mjs from
docs/qa/lanes/kit into tests/pwa and run
`PORT=<your port> npx playwright test -c ux.config.mjs`. It must pass for the parts your lane owns:
- Thumb reach (phones 390x844, 360x740): the centre of every primary action — Where-are-you-going, nearest shelter, route cards, Start,
  nav Exit — sits in the bottom 55% of the screen. Rarely-used controls (search, profile, vehicle, back, swap) may stay at the top.
- Sunlight contrast: depth badge text vs badge fill >= 7:1 in light AND dark for safe/watch/avoid; nav distance, street, water-ahead
  value and status >= 7:1. Fix with badge-specific colours, not by changing shared tokens used elsewhere.
- NEVER kill, stop or signal a process you did not start yourself in this run (no `kill <pid>` of something found via ss/lsof/ps, no
  pkill/killall). Other agents' servers and services share this machine. If a port is busy, use a different port.
