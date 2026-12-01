# Edge functions

The `service_role` key is only ever used here, provided by Supabase, never in client code.

- `nopa-cron`: every 15 minutes (pg_cron). Purges removed audio, sends the morning nudge, and
  emails senders who asked to hear when their message was opened. That email needs a sending
  address: Vault secrets `nopa_resend_key` and `nopa_mail_from` (e.g. `Nopa <hello@your-domain>`).
  Until both exist, nothing is emailed and the sender page does not offer it.
- `nopa-reply`: gives a sender's browser a 10-minute link to the athlete's voice reply, in
  exchange for the token only that browser holds.
