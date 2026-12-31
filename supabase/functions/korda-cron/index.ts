// korda-cron: called every 15 minutes by pg_cron (see migration 20261130001000).
//   1. Purge audio of removed messages and uploads never attached to a message, and photos of
//      removed posts and deleted circles (#42).
//   2. Send the one push of each training day (#40): who is with the athlete today.
//   3. Send the evening reminder while today's session is still open (#55, change 020).
//   4. Email senders who asked to hear when their message was opened (once a sending address
//      exists: Vault korda_resend_key and korda_mail_from, see change 013).
// Uses the service role key, which Supabase provides to edge functions. Callers must send the
// shared secret in x-korda-cron. The secret and the VAPID keys come from function secrets when
// set, otherwise from Vault (korda_cron_secret, korda_vapid_public, korda_vapid_private) through
// the service-role-only korda_cron_settings(). Without VAPID keys anywhere, the first run makes
// a pair and stores it in Vault (korda_save_vapid).
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import webpush from 'npm:web-push@3.6.7';
import { bySubscription, pushText, pushUrl, reminderText, reminderUrl, type PushRow, type ReminderRow } from './push.ts';
import { openedEmail, type OpenedRow } from './opened.ts';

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

async function purgePhotos(): Promise<number> {
  const { data, error } = await db.rpc('photos_to_purge', { p_limit: 500 });
  if (error) throw error;
  const paths = (data as { path: string }[]).map((r) => r.path);
  if (!paths.length) return 0;
  const { error: removeError } = await db.storage.from('photos').remove(paths);
  if (removeError) throw removeError;
  const { error: doneError } = await db.rpc('photos_purged', { p_paths: paths });
  if (doneError) throw doneError;
  return paths.length;
}

type Settings = { cron_secret: string | null; vapid_public: string | null; vapid_private: string | null };

async function settings(): Promise<Settings> {
  const fromEnv: Settings = {
    cron_secret: Deno.env.get('KORDA_CRON_SECRET') ?? null,
    vapid_public: Deno.env.get('VAPID_PUBLIC_KEY') ?? null,
    vapid_private: Deno.env.get('VAPID_PRIVATE_KEY') ?? null,
  };
  if (fromEnv.cron_secret && fromEnv.vapid_public && fromEnv.vapid_private) return fromEnv;
  const { data, error } = await db.rpc('korda_cron_settings');
  if (error) throw error;
  const vault = ((data as Settings[] | null) ?? [])[0];
  return {
    cron_secret: fromEnv.cron_secret ?? vault?.cron_secret ?? null,
    vapid_public: fromEnv.vapid_public ?? vault?.vapid_public ?? null,
    vapid_private: fromEnv.vapid_private ?? vault?.vapid_private ?? null,
  };
}

/** Gets web push ready to send. False while there are no keys yet. */
async function pushReady(s: Settings): Promise<boolean> {
  let publicKey = s.vapid_public, privateKey = s.vapid_private;
  if (!publicKey || !privateKey) {
    // First run: make the key pair here and keep it in Vault. The app reads the public half.
    const keys = webpush.generateVAPIDKeys();
    const { error } = await db.rpc('korda_save_vapid', { p_public: keys.publicKey, p_private: keys.privateKey });
    if (error) throw error;
    const stored = await settings();
    publicKey = stored.vapid_public; privateKey = stored.vapid_private;
    if (!publicKey || !privateKey) return false;
  }
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'https://ericmschaap.github.io/nopa/', publicKey, privateKey);
  return true;
}

const appUrl = Deno.env.get('KORDA_APP_URL') ?? 'https://ericmschaap.github.io/nopa/app/';

type Device = Pick<PushRow, 'subscription_id' | 'endpoint' | 'p256dh' | 'auth' | 'local_day'>;
type Notice = { title: string; body: string; url: string; tag: string };

/** One notification per device, marked with `sentRpc` once it is out so it never goes twice. */
async function notify<R extends Device>(rows: R[], notice: (rows: R[]) => Notice, ttlHours: number, sentRpc: 'nudge_sent' | 'reminder_sent'): Promise<number> {
  let sent = 0;
  for (const mine of bySubscription(rows)) {
    const { subscription_id, endpoint, p256dh, auth, local_day } = mine[0];
    try {
      // Urgency high, or iPhones in low-power mode may hold the push back until it is too late.
      await webpush.sendNotification(
        { endpoint, keys: { p256dh, auth } },
        JSON.stringify(notice(mine)),
        { TTL: ttlHours * 3600, urgency: 'high' },
      );
      await db.rpc(sentRpc, { p_subscription_id: subscription_id, p_local_day: local_day });
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // The browser unsubscribed or the subscription expired: forget it.
      if (status === 404 || status === 410) await db.rpc('push_subscription_gone', { p_subscription_id: subscription_id });
      else console.error('push failed', status, (e as Error).message);
    }
  }
  return sent;
}

/** The one message of a training day (#40). */
async function sendPushes(s: Settings): Promise<number> {
  if (!(await pushReady(s))) return 0;
  const { data, error } = await db.rpc('pushes_due', {});
  if (error) throw error;
  return notify(data as PushRow[], (rows) => ({ ...pushText(rows), url: pushUrl(appUrl, rows[0].local_day), tag: 'training-day' }), 6, 'nudge_sent');
}

/** The evening reminder (#55). Kept for two hours at most, so it never arrives the day after. */
async function sendReminders(s: Settings): Promise<number> {
  if (!(await pushReady(s))) return 0;
  const { data, error } = await db.rpc('reminders_due', {});
  if (error) throw error;
  return notify(data as ReminderRow[], (rows) => ({ ...reminderText(rows), url: reminderUrl(appUrl, rows), tag: 'how-did-it-go' }), 2, 'reminder_sent');
}

async function sendOpenedEmails(): Promise<number> {
  const { data: mail, error: mailError } = await db.rpc('korda_mail_settings');
  if (mailError) throw mailError;
  const { resend_key, mail_from } = ((mail as { resend_key: string | null; mail_from: string | null }[] | null) ?? [])[0] ?? {};
  if (!resend_key || !mail_from) return 0;   // no sending address yet: the sender page doesn't offer it either
  const links = {
    senderUrl: Deno.env.get('KORDA_SENDER_URL') ?? 'https://ericmschaap.github.io/nopa/supporter/',
    appUrl: Deno.env.get('KORDA_APP_URL') ?? 'https://ericmschaap.github.io/nopa/app/',
  };
  const { data, error } = await db.rpc('opened_emails_due', {});
  if (error) throw error;
  let sent = 0;
  for (const row of data as OpenedRow[]) {
    const { subject, text, html } = openedEmail(row, links);
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${resend_key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: mail_from, to: [row.email], subject, text, html }),
    });
    if (!res.ok) { console.error('opened email failed', res.status, await res.text()); continue; }
    const { error: doneError } = await db.rpc('opened_email_sent', { p_note_id: row.note_id });
    if (doneError) throw doneError;
    sent++;
  }
  return sent;
}

Deno.serve(async (req) => {
  let s: Settings;
  try { s = await settings(); } catch (e) { return new Response((e as Error).message, { status: 500 }); }
  if (!s.cron_secret || req.headers.get('x-korda-cron') !== s.cron_secret) return new Response('forbidden', { status: 403 });
  const result: Record<string, number | string> = {};
  try { result.purged = await purgeAudio(); } catch (e) { result.purgeError = (e as Error).message; }
  try { result.photosPurged = await purgePhotos(); } catch (e) { result.photoPurgeError = (e as Error).message; }
  try { result.pushed = await sendPushes(s); } catch (e) { result.pushError = (e as Error).message; }
  try { result.reminded = await sendReminders(s); } catch (e) { result.remindError = (e as Error).message; }
  try { result.emailed = await sendOpenedEmails(); } catch (e) { result.emailError = (e as Error).message; }
  return Response.json(result);
});
