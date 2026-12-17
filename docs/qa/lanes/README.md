# UI polish lanes (17 Dec 2026)

Planner/reviewer: Claude Opus. Implementers: Sonnet subagents (see the orchestration protocol in the session notes).
Each lane has its own branch, cut from `field-instrument`. Briefs: `common.md` (shared rules) plus the lane file(s).

| Lane | Branch | State |
|---|---|---|
| Map labels | `fi-labels` | Reviewed and accepted (13/13 smoke, sunlight contrast passes) |
| App shell | `fi-shell` | Reviewed and accepted (16/16 smoke) |
| Login + account screens | `fi-login` | Implementer done, NOT yet reviewed |
| Explore dock | `fi-dock` | WIP: implementer stopped during its final screenshot run; finish + review |
| Top chrome + guide | `fi-chrome` | WIP: implementer stopped mid-task (C3/C5, CSS sizes left); finish + review |

Kit (copy into `tests/pwa/` of a lane checkout; give each lane its own port):
- `kit/shots.spec.mjs` + `kit/shots.config.mjs`: fixed screenshot matrix (`PORT=.. OUT=.. [ONLY=regex] [STATES=a,b] npx playwright test -c shots.config.mjs`).
- `kit/ux.spec.mjs` + `kit/ux.config.mjs`: rider checks (thumb reach in the bottom 55% on phones; depth badge and nav text contrast >= 7:1).

Bug-fix plan for the QA swarm: `../2026-12-17-fix-plan.md` (wave 2 lanes R, N, K not started).
