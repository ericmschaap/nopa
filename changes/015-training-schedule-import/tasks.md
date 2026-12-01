# 015 — Tasks

Nothing to build until Eric agrees the beta path (decision 1 in `proposal.md`).

- [ ] Eric: decide the beta path and try Garmin's Publish Calendar (spec issue)
- [ ] Design: "Bring in your plan" entry, help list and preview screen in Figma
- [ ] `athlete/src/lib/planImport.ts`: parse `.ics` (dates, all-day, durations, time zones, recurring events) and guess kind, with tests
- [ ] Edge function `plan-import`: fetch an `https`/`webcal` link once, size and time limits, return events, keep nothing
- [ ] App: import from file or link, preview, "Use this plan" via `set_session` / `remove_session`
- [ ] Spec delta merged into `specs/plan/spec.md`
