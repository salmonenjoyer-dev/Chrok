# Lane C — top chrome, controls, directions header, guide, nav HUD (port 4193)
Owns: frontend/src/pages/MapPage/components/VehicleChips.tsx, TopBar.tsx, MapControls.tsx, Tour.tsx, NavHud.tsx,
frontend/src/styles/chrome.css, responsive.css, tour.css, nav.css. (Not panels.css, not i18n — if you need a string, use an existing key or report it.)

Problems seen in screenshots: (a) the Shelter chip sits in the Moto/Rickshaw/Car row styled like a 4th vehicle though it is an action;
(b) on phone directions, "Demo start · Toul Kork" is shrunk to a 11px caption above the destination field, so the start point reads as unimportant;
(c) on desktop the right column is scattered: profile top, legend below, control stack vertically centred floating mid-screen, and the (c) map-credit
button floats beside the bottom-left dock; (d) legend title "FLOOD DEPTH" and nav "WATER AHEAD" are tracked uppercase, unlike other labels;
(e) the guide (Tour) draws a double blue outline (target ring + a focus outline on the programmatically focused card) and its card covers the
controls right next to the highlighted target.

Required outcome:
1. Delete the Shelter chip and its separator from VehicleChips (the dock lane moves the action into the suggestions). Moto/Rickshaw/Car become one
   segmented control: a pill track with three equal pill segments, exactly as wide as the search pill above it on every size (phone: the width left
   of the profile button). Active segment = brand fill; on >=768 it also shows the clearance sub-line already rendered (vchip-sub). Remove dead CSS
   (.vchip-shelter, .chip-sep etc.).
2. Phone directions header (.dir-top, <768): From and To are two equal full-height (44px) fields stacked with a small gap, each with its leading
   marker (dot for start, pin for destination) and a thin connector line between the markers; back button left, swap button right, both vertically
   centred on the pair. Mode row (moto/rickshaw/car/walk times) fits without truncation at 360px wide, in Khmer too. Desktop/tablet header unchanged
   unless misaligned.
3. Right column, >=768: profile button, legend card, control stack stacked from the top at the standard inset with 12px gaps, all sharing the same
   right edge; the control stack sits directly below the legend (not vertically centred). The map-credit (c) toggle moves to the bottom-right corner
   at the standard inset. Phone layout of the control stack stays as is (it is measured by usePhoneLayout); keep the (c) toggle on phone where it
   cannot overlap the dock or stack.
4. Labels: legend title and every small label you own use one style — Inter 600 12-13px, sentence case, normal tracking, var(--mute). This covers
   .legend-title, .legend-head, nav "Water ahead". Remove uppercase/letter-spacing.
5. Tour: no outline on the card when focused programmatically (keep :focus-visible rings on its buttons). Card placement: never overlap the
   highlighted target or any control within 8px of it; prefer below, then above, then side; keep fully on screen with 12px margin. The shelter step
   now targets [data-tour="shelter"] which the dock lane puts on the first suggestion row (in your worktree that row has no attribute yet — the step
   is then skipped; that's fine, just make placement generic). Order stays: search, vehicles, shelter, layers, forecast, route, report, profile.
6. Nav HUD on phone: turn card distance >= 28px, street 15px; "Then" hint readable (>= 13px, icon 16px). Keep desktop as is.
Acceptance shots: all sizes explore/directions/nav/tour/tour3, dark + Khmer.
