## ROUND 2 — review of your first pass, plus new bugs. This overrides the brief above where they differ.
Your first pass is still uncommitted in this worktree (auth.css). Keep what works: desktop top/bottom alignment, iPad portrait, demo badge.
Ownership now ALSO includes frontend/src/pages/LoginPage/screens/*, frontend/src/pages/LoginPage/components/*, useForm.ts, validation.ts,
and tests/pwa/smoke.spec.mjs (add tests only). Still no i18n/* edits (copy lives in copy.ts — you own it).

Review findings (fix all; your report said "met" for these but the screenshots show otherwise — measure what is DRAWN, not the box):
R1. laptop 1440x830 dark/light: ~85px of empty space between the hero's ground band (bottom of the drawn art, ~y595) and the conditions
    card (~y682). Required: the gap between the bottom of the drawn hero art and the conditions card <= 24px. Keep top/bottom alignment with
    the login card. Do it by letting the hero area take the free height with the art anchored to the BOTTOM of its area (sky/rain above is
    fine), not by adding a gap. Same at 1180x820.
R2. phone 390x844 and small 360x740 (light+dark): the "12 cm clearance" tag wraps onto two lines and floats above the gauge, detached from the
    dashed clearance line. Required: one line, its vertical centre on the dashed clearance line (+/-3px), not overlapping the gauge numbers or
    the "7 cm" water tag, at every width 360-1440 and in Khmer. Shrink the tag text (min 11px) / move it right of the gauge if needed.
R3. iPad landscape 1180x820: headline is flush at 16px from the screen edge. At >=1024 the two-column block gets >= 40px side margins
    (centred, max-width ~1240px).

New bugs from the QA swarm (verify each repro first, then fix; keep ids #loginForm #loginEmail #loginPassword):
B1 (P1). The skip link `href="#authMain"` changes the URL hash; App.tsx only shows the login page for auth hashes, so activating it dumps
    the user on the map. Fix in LoginPage: on click/Enter, preventDefault and focus the #authMain element (tabIndex=-1). Add a smoke test:
    open #login, focus the skip link, press Enter → #loginForm still visible and document.activeElement is #authMain or inside it.
B2. Login inputs have a ~22px-tall hit area — tapping the field padding or the leading icon does nothing. The whole visible field box (>=44px)
    must focus the input (label-wrap or make the input fill the box).
B3. OTP (VerifyScreen) shows a stale success message and an error at the same time — setting one must clear the other.
B4. At 360px the legal links (Register: Terms / Privacy + checkbox) overlap: tapping Terms opens Privacy and part of Privacy toggles the checkbox.
    Each link and the checkbox need separate >= 44px targets that don't overlap.
B5. "Use another email/phone" opens Forgot Password; it must open Register.
B6. The Terms error stays after Terms is accepted — revalidate that field on change once it has shown an error.
B7. Auth screens keep the previous screen's scroll position — scroll to top on screen change.
B8. At 1440x900 the Register primary button is clipped — the card must fit or scroll inside the viewport with the button fully reachable.
B9. Invalid fields have no visible focus ring — focus style must show on invalid fields too.
B10. The Privacy toast has a grammar error — fix the copy (en; km if it has the same problem).

Shots to deliver: the full login matrix again (ONLY=. STATES=login) PLUS Register, Forgot and Verify screens at phone 390x844, small 360x740
and laptop 1440x900 light (add states register/forgot/verify to shots.spec.mjs: page.goto('./#register') etc. — check SCREENS in
useAuthScreen.ts for the exact hash names). Report each R and B item with evidence.
Do NOT edit useAuthScreen.ts (another lane owns it); do B7 in LoginPage.tsx.
