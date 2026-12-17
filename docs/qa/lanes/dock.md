# Lane A — explore dock (port 4191)
Owns: frontend/src/pages/MapPage/components/ClearancePanel.tsx, PlaceRow.tsx, frontend/src/pages/MapPage/MapPage.tsx (sheet block only),
frontend/src/hooks/useBottomSheet.ts, frontend/src/hooks/usePhoneLayout.ts, frontend/src/styles/panels.css, frontend/src/i18n/en.ts, frontend/src/i18n/km.ts.

Problem: on a 390x844 phone the explore screen gives the map only a ~140-520px strip. The forecast pill and the "Where are you going?" card are two
separate floating cards (~300px tall, opened by default), and the drag handle floats bare over the map. On desktop the same two cards float apart.
A separate lane is DELETING the "Shelter" chip from the vehicle row; the nearest-shelter action must now live in this dock.

Required outcome:
1. ONE card. Forecast segment (Now/+15/+30/+60) and its meta line (rain, "+30 min: N streets flood"), the Where-are-you-going button and the
   suggestions all live in a single surface (.dock becomes one card; reuse existing classes, remove the now-dead second-card styling).
2. Phone (<768) explore opens COLLAPSED on every load. Collapsed card = handle grip INSIDE the card's top edge, forecast segment, meta line,
   Where-are-you-going button, and the nearest-shelter row (see 4). Nothing else. Measured: card top edge >= 600px at 390x844 and >= 500px at 360x740
   (Khmer may be <= 16px taller). Tap/drag the handle (or swipe up on the card) expands it to also show the hint and the other two suggestions;
   drag down/tap collapses. The existing collapsed/expanded state in useBottomSheet + panels.css already exists — reuse it, just default to collapsed
   and restyle.
3. Desktop/tablet (>=768): the single card is bottom-left at the standard inset, exactly the same width as the search pill above (.top search,
   ~420px desktop), always expanded, no handle.
4. Nearest shelter = the first suggestion (QUICK_PICKS[0] is already nearestShelter()). Give that row data-tour="shelter", a distinct leading icon
   (shelter icon on a var(--safe-soft) square with var(--safe-icon) glyph) and a secondary line that says what it is: "Nearest dry shelter · <dist>"
   style copy (new i18n key, en + km). Tapping it opens directions to it (existing onOpenPick). It stays visible when collapsed.
5. "SUGGESTIONS" label: sentence case ("Suggestions"), no uppercase/tracking. Update the guide copy for the shelter step (i18n tour step text that
   currently says "Tap Shelter to open...") to point at this row, e.g. "Nearest shelter: tap it for a dry route to the closest shelter."
   Leave the `shelterChip` i18n key in place (the other lane still references it until merge).
6. usePhoneLayout must still pick a control-stack layout that never overlaps the dock (test 'phone: control stack never overlaps the bottom dock').
   With the shorter dock, the vertical stack should fit at 390x844 — check it.
Acceptance shots to inspect closely: phone/small light+dark+km explore & exploreOpen, laptop & iPad explore, tour3 (shelter step must highlight the row).
