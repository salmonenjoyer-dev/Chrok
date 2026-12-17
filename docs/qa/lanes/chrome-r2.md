## Round 2 items (batched into this pass) — from a QA swarm; reproduce each first
C1 (P1). The guide's taps pass through: following "Tap …" instructions skips steps and ends the guide (tapping Shelter jumps 3/8 → 4/8 → 7/8
    Done; tapping Where-to closes and completes it; tapping Layers opens the panel under the card). Make the guide modal: the dim layer
    swallows pointer events; a tap inside the highlight ring counts as Next and does NOT fire the control underneath; focus is trapped in the
    card (Tab cycles its buttons); Escape skips. Replaying the guide must skip targets that are hidden or covered.
C2. Profile menu: focus the first item on open; ArrowUp/ArrowDown move between items; Escape/Tab close it and return focus to #profileBtn.
    The language switch keeps focus on its control after switching.
C3. Layers trigger gets aria-expanded; closing the panel returns focus to the trigger. On phones, opening the profile menu closes the
    Layers panel (it currently covers "Show guide").
C4. Swap button in the directions header is always disabled: remove it (reviewer decision; do not wire it up). Keep the header balanced.
C5. "Reset north" tile loses its active styling and half its needle when the map is tilted / 3D on (light theme): fix the tile states.
C6. Sizes: credit toggle 44x44; layer toggle labels and nav safety text >= 12px; "Landmarks" must not wrap mid-word in the Layers panel;
    Khmer profile menu clipped at 740x360 — make the menu scroll within the viewport.
C7. 844x390 (tablet layout, short): the legend card must not sit under the control stack.
