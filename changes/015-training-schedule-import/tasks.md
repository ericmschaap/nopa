# 015 — Tasks

All in issue #29 / one PR, since the parts only make sense together.

- [x] Research and proposal
- [x] `athlete/src/lib/planImport.ts`: read `.ics` (all-day and timed events, durations, time zones, weekly and daily repeats, excluded and moved days) and guess kind and length, with tests
- [x] `import_plan` SQL function, owner only, keeps messages on days that stay; tests in `e2e/db.test.mjs`
- [x] Edge function `plan-import`: fetch an `https`/`webcal` link once, public hosts only, 10 s and 2 MB limits, keeps nothing
- [x] App: "Bring in your plan" from the usual-week screen and the goal screen, link or file, one tap
- [x] Spec merged into `specs/plan/spec.md` (R6)
- [ ] Go live: apply the migration and deploy `plan-import` (after Eric's OK), then merge
- [ ] Figma: add the import screen to the athlete flow so the file stays true
- [ ] Archive this change after a real calendar has been brought in on the live app
