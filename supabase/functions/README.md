# Edge functions

- `nopa-cron`: every 15 minutes, purges removed audio and sends the morning nudge. Called by
  pg_cron with a shared secret (`verify_jwt = false`).
- `plan-import`: fetches a calendar link once for a signed-in athlete and returns its text, so
  the app can bring in a plan (change 015). Public https hosts only, 10 s, 2 MB. Keeps and logs
  nothing.

The `service_role` key is only ever used here, through the Supabase secret store, never in
client code.
