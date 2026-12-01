# 013 — tasks

Agreed by Eric on 1 Dec 2026 (email to senders, voice replies up to 20 s, roadmap list).
Built in one PR (#25, closes #24), like 012. Each line points at the tests that check it.

- [x] Migration `20261201000200_pull.sql`: circle source on events, `thank_note`,
      `reply_to_note`, `remove_reply`, `note_replies` with RLS, reply audio in storage,
      opened email (`note_contacts` reused, `ask_opened_email`, `stop_opened_emails`,
      `opened_emails_due`), `feedback` and `roadmap_votes` — `e2e/db.test.mjs`
- [x] `nopa-cron` sends the opened email through Resend once Vault has `nopa_resend_key` and
      `nopa_mail_from` — `opened.test.ts`
- [x] `nopa-reply` edge function: a 10-minute link to a voice reply for the sender's browser
- [x] Sender page: no install, "This is your circle", heart and reply on the link, quiet "start a
      circle" with its source, email offer (only once sending works), stop link, feedback link
      — `e2e/pull.spec.mjs`, `e2e/supporter.spec.mjs`
- [x] App: thank and reply (written, or voice on the web), where a circle came from, feedback
      link — `source.test.ts`, `recordWav.test.ts`, `e2e/pull.spec.mjs`
- [x] Feedback and "I'd use this" page at `feedback/` — `e2e/pull.spec.mjs`
- [x] Spec deltas merged into `specs/` (share-links R6–R9, messages R5–R6, feedback, product.md)
- [ ] Go live: run `go-live/013-pull-database.sql`, deploy `nopa-cron` and `nopa-reply`
      (verify_jwt off), then merge (publishes `app/` and the pages)
- [ ] Front door (PR #21): its "start a circle" links get `?from=front_door`, and a link to
      `feedback/`
- [ ] Buy the domain, verify it in Resend (EU region), set the two Vault secrets: the email
      offer then appears by itself
- [ ] Figma frames for the reply on a card, the thank-you screen and the feedback page (once the
      Starter plan's limit allows)
- [ ] Notion decisions log: new personal data (sender email, replies, feedback)
- [ ] Archive this change once live
