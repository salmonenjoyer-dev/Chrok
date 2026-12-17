## Round 2 items (batched into this pass)
D1. Short-landscape tablet (>=768 wide and <=500 tall, e.g. 844x390): today the Where-to button is clipped off the top of its card and the
    suggestions run below the screen (bottom 422 > 390). The dock must fit on screen with the Where-to button visible; suggestions scroll
    inside the card. Add 844x390 to your measurements.
D2. Khmer mode shows English district/street descriptors ("Market · covered arcade", "Chamkar Mon", "Daun Penh") on Where-to rows, search and
    place rows. Add Khmer descriptors in frontend/src/data/places.ts (you own it for this) and render the right language via the existing
    nameOf/i18n pattern. Verify phone-light-km-explore.
D3. The forecast meta line is stuck on "+30 min: 3 streets flood": ClearancePanel counts spot.d[2] (always +30). Count at the selected step
    and word it for that step (Now: "N streets flooded now"; +15/+30/+60: "+N min: M streets flood"; 0 → "No streets flooded"), en + km.
