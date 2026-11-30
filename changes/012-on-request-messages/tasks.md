# 012 — tasks

All in one PR (closes #18, #10, #11). Each scenario points at the test that checks it.

- [x] Migrations `20261130000800` (written messages, sender token, events), `…0900` (deletion,
      uploads, own link, idle accounts), `…1000` (plan to finish date, streak = opened, nudge, cron)
      — `e2e/db.test.mjs`
- [x] Edge function `nopa-cron`: purge audio, send the morning nudge — `nudge.test.ts`
- [x] Sender page: write by default, say it, what you sent, remove, no contact, Open Graph,
      "start your own" — `e2e/supporter.spec.mjs`
- [x] Athlete app: Today as cards, read / play / play all, remove, new link, own link, delete
      goal, morning message, date picker, calendar paging — `e2e/messages.spec.mjs`,
      `e2e/athlete-corners.spec.mjs`, `plan.test.ts`
- [x] Streak counts opened — `e2e/streak.spec.mjs`, `e2e/db.test.mjs`
- [x] Specs merged into `specs/` (messages is new; session-playback marked phase 2)
- [ ] Go live: apply migrations to the hosted project, Vault secrets and function secrets,
      deploy `nopa-cron`, publish `app/`
- [ ] Notion: decisions log entries and Sprint 1 update
- [ ] Figma: frames for Today cards and Write / Say it, once the new visual identity is agreed
- [ ] Archive this change after it is live
