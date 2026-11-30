// nopa-cron: called every 15 minutes by pg_cron (see migration 20261130001000).
//   1. Purge audio of removed messages and uploads never attached to a message.
//   2. Send the morning nudge on training days with messages waiting.
// Uses the service role key, which Supabase provides to edge functions. Callers must send the
// shared secret in x-nopa-cron (stored in Vault as nopa_cron_secret and as the NOPA_CRON_SECRET
// function secret).
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import webpush from 'npm:web-push@3.6.7';
import { bySubscription, nudgeText, type NudgeRow } from './nudge.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

async function purgeAudio(): Promise<number> {
  const { data, error } = await db.rpc('audio_to_purge', { p_limit: 500 });
  if (error) throw error;
  const paths = (data as { path: string }[]).map((r) => r.path);
  if (!paths.length) return 0;
  const { error: removeError } = await db.storage.from('notes').remove(paths);
  if (removeError) throw removeError;
  const { error: doneError } = await db.rpc('audio_purged', { p_paths: paths });
  if (doneError) throw doneError;
  return paths.length;
}

async function sendNudges(): Promise<number> {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY'), privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!publicKey || !privateKey) return 0;
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'https://ericmschaap.github.io/nopa/', publicKey, privateKey);
  const appUrl = Deno.env.get('NOPA_APP_URL') ?? 'https://ericmschaap.github.io/nopa/app/';

  const { data, error } = await db.rpc('nudges_due', {});
  if (error) throw error;
  let sent = 0;
  for (const rows of bySubscription(data as NudgeRow[])) {
    const { subscription_id, endpoint, p256dh, auth, local_day } = rows[0];
    const { title, body } = nudgeText(rows);
    try {
      await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify({ title, body, url: appUrl }), { TTL: 4 * 3600 });
      await db.rpc('nudge_sent', { p_subscription_id: subscription_id, p_local_day: local_day });
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // The browser unsubscribed or the subscription expired: forget it.
      if (status === 404 || status === 410) await db.rpc('push_subscription_gone', { p_subscription_id: subscription_id });
      else console.error('nudge failed', status, (e as Error).message);
    }
  }
  return sent;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('NOPA_CRON_SECRET');
  if (!secret || req.headers.get('x-nopa-cron') !== secret) return new Response('forbidden', { status: 403 });
  const result: Record<string, number | string> = {};
  try { result.purged = await purgeAudio(); } catch (e) { result.purgeError = (e as Error).message; }
  try { result.nudged = await sendNudges(); } catch (e) { result.nudgeError = (e as Error).message; }
  return Response.json(result);
});
