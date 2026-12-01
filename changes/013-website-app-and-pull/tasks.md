# 013 — tasks

Issues are created once Eric agrees the proposal (spec issue linked in the PR).

- [ ] Sender page: "This is your circle" for the athlete, no install banner, keep the soft
      prompt after sending, carry the source on "Start your own circle"
- [ ] Referral source: record where each circle came from — migration + `e2e/db.test.mjs`
- [ ] Athlete thank and reply on opened cards; sender sees it on the link — migration with RLS,
      app, sender page, tests
- [ ] Optional sender email and the one-time "opened" note (edge function, provider in the EU,
      "stop these" link) — needs the domain decision
- [ ] Feedback and roadmap page on the website — migration on the early-access pattern, tests
- [ ] Figma frames for the thank-you screen, reply on a card, opened email, feedback page (in L1);
      every new page uses the shared tokens from `design/tokens.mjs` (PR #23)
- [ ] Merge spec deltas, update `product.md`, decisions log, archive
