# Edge functions

The `service_role` key is only ever used here, provided by Supabase, never in client code.

- `korda-cron`: every 15 minutes (pg_cron). Purges removed audio, sends the training-day
  message and the evening reminder, and emails senders who asked to hear when their message was opened. That email needs a sending
  address: Vault secrets `korda_resend_key` and `korda_mail_from` (e.g. `Korda <hello@your-domain>`).
  Until both exist, nothing is emailed and the sender page does not offer it.
- `korda-reply`: gives a sender's browser a 10-minute link to the athlete's voice reply, in
  exchange for the token only that browser holds.
- `plan-import`: fetches a calendar link once for a signed-in athlete and returns its text, so
  the app can bring in a plan (change 015). Public https hosts only, 10 s, 2 MB. Keeps and logs
  nothing. Needs a signed-in caller (`verify_jwt = true`).
