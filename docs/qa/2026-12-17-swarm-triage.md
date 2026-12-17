# Bug-swarm triage, 17 Dec 2026 (branch field-instrument)

Ten DeepSeek QA testers exercised a frozen build of `field-instrument` at commit 9c9e3ef, the build before f928a24. Each tester wrote a BUGS.md file with steps, expected and actual results, screenshots, and a confidence note. This file merges those reports: duplicates are folded together and items are grouped by area. Full reports, with exact repro steps and screenshot paths:

`/tmp/claude-1000/-home-salmon-Chrok/5a8eead3-a036-461b-ae06-79396e45129b/scratchpad/qa/tNN/BUGS.md`

| Tester | Area |
|---|---|
| t01 | Phone explore, search, place cards |
| t02 | Directions and navigation |
| t03 | Login and account screens |
| t04 | Tablet |
| t05 | Desktop, keyboard, accessibility |
| t06 | Theme and language (pending) |
| t07 | Map layers and controls (pending) |
| t08 | PWA, offline, resilience |
| t09 | First-visit guide |
| t10 | Odd viewports |

## Probably fixed already; verify, don't plan

Commits 1ceda5a and f928a24 shipped after the testers' snapshot. Re-check these items against the current build before planning any work on them.

- Map credit buried, off-screen, or under 44px (t01, t04, t10). The credit is now a © button.
- Directions "Leave Now/+15/+30/+60" strip clipped at the top of the sheet at 360×640 (t01, t10). The directions sheet now has a fixed height that scrolls.
- Depth legend overlaps the control stack; legend toggle unreachable at 740×360 (t10). The stack and legend now get a phone layout pass.
- Explore suggestions clipped at 844×390 (t10). The dock now collapses.

## P1: broken flows or wrong information

1. **"Fastest" is slower than "Best route"** in 58 of 96 destination, mode and time combinations. For example, BKK1 at +30: Best 22 min, Fastest 32 min (t02). The label and the ETA logic disagree.
2. **A flooded route is labelled "Stays on high ground"** with "Max water 32/48 cm" for Phsar Depo at +30 and +60 (t02). The fallback dry path crosses flood spots. Related: "Avoids 2 flooded streets" appears when nothing is flooded (t02, P2).
3. **The login skip link opens the guest map** (t03, t05). `href="#authMain"` is not an auth hash, so App switches to the map. This regression came from the guest-first change.
4. **Following the guide's own "Tap …" instructions skips steps and ends the guide** (t09). Taps pass through the overlay. Tapping Shelter jumps from 3/8 to 4/8 and then to 7/8 "Done"; tapping Where-to closes the guide and marks it complete; tapping Layers opens its panel under the card. Related: keyboard focus escapes the tour, which is not modal (t05, t09).
5. **A transient failure on the lazy MapPage chunk gives a permanent blank white screen** (t08). There is no error boundary, retry, or loading message. Related, P2: a 5xx on page load replaces the installed offline app with a raw error page (t08).
6. **Explore controls are unreachable by Tab** (t05). The order is canvas, 20 markers named "Map marker", then search. Focusing search opens the search view, which hides the chips, forecast, Where-to, legend and stack.
7. **Navigation instructions are never announced** to screen readers (t05).

## P2: visible defects

### Directions and navigation (t02, t08)
- Navigation camera centres the rider using the old directions-sheet padding.
- Map panning is ignored during navigation, so Re-center can never be reached.
- "WATER AHEAD 32 cm" stays on screen after "You have arrived".
- Back from Directions returns to the wrong screen, depending on destination type.
- Swap button is always disabled.
- Double-tapping a suggestion starts navigation and skips the preview.
- Double-tapping Exit exits navigation and then restarts it.

### History and back button (t08)
- The browser/Android Back button exits the app from any sheet instead of closing the view.

### Auth screens (t03)
- Login inputs have a 22px-tall hit area; tapping the padding or the icon does nothing.
- OTP screen shows a stale success message and an error at the same time.
- At 360px the legal links overlap: tapping Terms opens Privacy, and part of Privacy toggles the checkbox.
- "Use another email/phone" opens Forgot Password instead of Register.
- The Terms error stays after Terms is accepted.
- Auth screens keep the previous scroll position.
- At 1440×900 the Register primary button is clipped.
- Document title stays on the auth title after returning to the map (t03, t08, P3).

### Phone explore, search, place (t01)
- Khmer mode shows English district/street descriptors on the Where-to card, search and place cards.
- Unsaving a place shows a "—" toast.
- At 360×640 the place toast covers card text.
- Overlapping Phsar Depo markers hide the depth and open the wrong card.
- Escape needs two presses to close search.

### Keyboard and accessibility (t01, t05)
- All 20 markers are named "Map marker".
- Map canvas has no focus ring.
- Profile menu: focus lands on the last item, arrow keys don't work, and Tab leaves the menu.
- Language switch drops focus to body.
- Layers panel closes to body, and its trigger lacks aria-expanded.
- Opening a place doesn't move focus into the card.
- View changes drop focus to body.
- Search results lack combobox/listbox semantics.
- Invalid login fields have no focus ring.

### Guide (t09)
- Typing in Search during step 1 hides the results.
- Replaying the guide with a place open highlights a hidden button.
- On phones, the Layers panel covers the profile menu, so "Show guide" can't be tapped.

## P3: polish
- "Landmarks" wraps to "Landmark"/"s" in Layers (t04).
- Khmer profile menu is clipped at 740×360 (t10).
- Some labels under 12px: navigation safety text, route bubbles (t02, t05).
- Duplicate keyboard stops on route bubbles (t02).
- No headings or main landmark on Explore (t05).
- Locate toast repeats "Toul Kork" (t05).
- Privacy toast has a grammar error (t03).
- Selected pin is hidden behind the place card at 360×640 (t01).

## Notes for planning
- The app is React 19 + TypeScript + Vite in `frontend/`. Tests are in `tests/pwa/smoke.spec.mjs` (13 tests).
- `pwa/` is the tracked build that Netlify serves (site chrok-field-instrument).
- Data is simulated demo data. Only one shelter is expected. Depths stay in cm by design.
- Items 1 and 2 are logic bugs in the route model (`frontend/src/lib/routeService.ts` and `frontend/src/data/routes.ts`).
- Item 3 is a one-line fix with a test.
- Item 5 needs an error boundary with a retry around the lazy MapPage.
