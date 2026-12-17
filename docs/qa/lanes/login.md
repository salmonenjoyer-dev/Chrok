# Lane D — login screen (port 4194)
Owns: frontend/src/pages/LoginPage/LoginPage.tsx, frontend/src/pages/LoginPage/copy.ts, frontend/src/styles/auth.css.
(Opened at #login, or Profile > Sign in. It has light and dark themes and Khmer.)

Problems (laptop 1440x830 dark): headline "Know the water before you ride." sits top-left, the scooter hero mid-left, the "Phnom Penh · now"
conditions card bottom-left, the login card centred right — none of their edges line up, large dead gaps, the left column uses ~60% of the height.
The "Demo sign-in · no account verified." badge squeezes beside the logo.

Required outcome:
1. >=1024px: two-column grid, gap 48-64px, content max-width ~1240px centred, vertically centred in the viewport. Left column top edge = headline top
   = login card top; left column bottom edge = conditions card bottom = login card bottom (+/- 4px). Left column order: headline, hero, conditions
   card, gaps <= 32px. Hero scales to the column width keeping its aspect ratio; the scooter, gauge and the 12 cm clearance tag stay fully visible
   and on their lines (it has had alignment bugs before — check).
2. 768-1023 and iPad portrait: single column, card first is NOT acceptable — keep hero on top but cap its height (~38vh) so the form starts above
   the fold at 820x1180.
3. Phone 390x844 & 360x740: scooter fully visible (a previous version lost the scooter on phone — this is a hard fail), headline, then card;
   conditions card after the form or compact above it — your call, but the Log in button must be reachable with at most one scroll.
4. Demo badge: on its own line under the logo/subtitle (not squeezed beside the logo), sentence case.
5. Keep all form behaviour, ids (#loginForm, #loginEmail, #loginPassword) and validation untouched.
Acceptance shots: login state at every size, dark + light (run ONLY=. STATES=login), Khmer.
