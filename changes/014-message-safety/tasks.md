# 014 — tasks

Layers 1 to 3 in one PR (closes #26). Layer 4 waits on Eric (#27).

- [x] Migration `20261201001200_message_safety.sql`: sender key, `hidden_at`, `blocked_senders`
      (RLS, owner reads names only), `hide_note`, `remove_sender`, `unblock_sender`, limits per
      browser and per day; hidden messages out of the link counts and the nudge — `e2e/db.test.mjs`
- [x] Sender page sends its browser key and explains refusals — `e2e/messages.spec.mjs`
- [x] Athlete app: "hide or remove" on each card, "Kept out" list — `e2e/messages.spec.mjs`
- [x] Spec `specs/message-safety/spec.md`; `product.md` and `recording` R8 updated
- [x] Types regenerated
- [ ] Go live: apply the migration to the hosted project (SQL for Eric's dashboard: it drops
      the old `submit_message`), then publish the app and sender page together
- [ ] Notion: decisions log entry (sender key hash, removed senders' first names)
- [ ] Figma: "hide or remove" choices and "Kept out", in the L1 look
- [x] Layer 4 step 1: rules in `…001400_screening_rules.sql`, held messages in the app — `e2e/db.test.mjs`, `e2e/messages.spec.mjs`
- [x] Test set (297 made-up messages) and `screening/eval.py`
- [ ] Eric tags the test set and runs the classifier and LLM locally (#27)
- [ ] Decide where steps 2–3 run (#27)
- [ ] Archive this change after it is live
