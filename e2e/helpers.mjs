// Small helpers for talking to the local Supabase stack with plain fetch.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { ANON_KEY, SERVICE_ROLE_KEY, SUPABASE_URL } from './local.mjs';

/** Call the API as a role. `token` defaults to the key itself (anon or service role). */
export async function api(path, { key = ANON_KEY, token, method = 'GET', body, headers = {} } = {}) {
  const isRaw = body instanceof Uint8Array;
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    method,
    headers: {
      apikey: key,
      authorization: `Bearer ${token || key}`,
      ...(body !== undefined && !isRaw ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isRaw ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, ok: res.ok, json };
}

export const rpc = (name, args, opts = {}) => api(`/rest/v1/rpc/${name}`, { method: 'POST', body: args, ...opts });

/** Service-role access for test setup and for looking at what was stored. */
export const admin = (path, opts = {}) => api(path, { key: SERVICE_ROLE_KEY, ...opts });

/** A fresh anonymous athlete: { id, token }. */
export async function newAthlete() {
  const r = await api('/auth/v1/signup', { method: 'POST', body: {} });
  if (!r.ok) throw new Error(`anonymous sign-in failed: ${JSON.stringify(r.json)}`);
  return { id: r.json.user.id, token: r.json.access_token };
}

/** Insert a circle straight into the database for an athlete. */
export async function seedCircle(athlete, { name = 'My first 10K', finish_date = '2027-06-13', athlete_name = 'Sam' } = {}) {
  const r = await admin('/rest/v1/circles', {
    method: 'POST',
    body: { owner_id: athlete.id, name, finish_date, athlete_name },
    headers: { prefer: 'return=representation' },
  });
  if (!r.ok) throw new Error(`seedCircle failed: ${JSON.stringify(r.json)}`);
  return r.json[0];
}

/** A valid mono 16-bit 22.05 kHz WAV holding a quiet tone. */
export function makeWav(seconds = 1, hz = 440) {
  const sr = 22050, n = Math.floor(seconds * sr);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / sr) * 8000), 44 + i * 2);
  return new Uint8Array(buf);
}

/** Where a sender holding this circle's link may upload. */
/** A sender browser's random key, as the sender page makes one. */
export const newSenderKey = () => randomUUID().replaceAll('-', '');

export const newAudioPath = (circle) => `inbox/${circle.share_token}/${randomUUID()}.wav`;

export function uploadAudio(path, bytes, opts = {}) {
  return api(`/storage/v1/object/notes/${path}`, {
    method: 'POST', body: bytes, headers: { 'content-type': 'audio/wav', ...(opts.headers || {}) }, ...opts,
  });
}

/** An older voice message, from before messages became text only (#41): the audio and the
 *  row go straight in as service role, as they would have been stored then. Returns { id, delete_token }. */
export async function sendVoice(circle, senderName = 'Anna', { seconds = 1, createdAt, sessionId = null, senderKey = newSenderKey() } = {}) {
  const path = newAudioPath(circle);
  const up = await api(`/storage/v1/object/notes/${path}`, { key: SERVICE_ROLE_KEY, method: 'POST', body: makeWav(seconds), headers: { 'content-type': 'audio/wav' } });
  if (!up.ok) throw new Error(`upload failed: ${JSON.stringify(up.json)}`);
  const deleteToken = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '');
  const hex = (s) => '\\x' + createHash('sha256').update(s).digest('hex');
  const r = await admin('/rest/v1/notes', {
    method: 'POST',
    headers: { prefer: 'return=representation' },
    body: {
      circle_id: circle.id, sender_name: senderName.trim(), kind: 'voice', audio_path: path, duration_ms: Math.round(seconds * 1000),
      session_id: sessionId, delete_token_hash: hex(deleteToken), sender_key_hash: hex(senderKey), ...(createdAt ? { created_at: createdAt } : {}),
    },
  });
  if (!r.ok) throw new Error(`voice seed failed: ${JSON.stringify(r.json)}`);
  return { id: r.json[0].id, delete_token: deleteToken };
}

/** A written message. Returns { id, delete_token }. */
export async function sendText(circle, senderName = 'Anna', body = 'Go well today!', { createdAt, sessionId = null, senderKey = newSenderKey() } = {}) {
  const r = await rpc('submit_message', { p_token: circle.share_token, p_sender_name: senderName, p_sender_key: senderKey, p_body: body, p_session_id: sessionId });
  if (!r.ok) throw new Error(`submit_message failed: ${JSON.stringify(r.json)}`);
  if (createdAt) await admin(`/rest/v1/notes?id=eq.${r.json[0].id}`, { method: 'PATCH', body: { created_at: createdAt } });
  return r.json[0];
}

/** A voice message; returns its id (most tests only need that). */
export async function sendNote(circle, senderName = 'Anna', opts = {}) {
  return (await sendVoice(circle, senderName, opts)).id;
}

/** Mark a note opened at a given time, straight in the database (for streak set-up). */
export async function setOpened(id, openedAt) {
  await admin(`/rest/v1/notes?id=eq.${id}`, { method: 'PATCH', body: { created_at: openedAt, heard_at: openedAt } });
}

export async function getNote(id) {
  const r = await admin(`/rest/v1/notes?id=eq.${id}`);
  return r.json[0];
}

/** Local calendar day as YYYY-MM-DD, `offset` days from today. */
export function day(offset = 0) {
  const d = new Date(Date.now() + offset * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Put a session straight into the plan. */
export async function seedSession(circle, offset, kind = 'light', minutes = 30) {
  const r = await admin('/rest/v1/sessions', {
    method: 'POST', body: { circle_id: circle.id, day: day(offset), kind, minutes }, headers: { prefer: 'return=representation' },
  });
  if (!r.ok) throw new Error(`seedSession failed: ${JSON.stringify(r.json)}`);
  return r.json[0];
}

/** Run SQL as postgres in the local database container, for set-up the API cannot do. */
export function sql(query) {
  return execFileSync('docker', ['exec', 'supabase_db_nopa', 'psql', '-U', 'postgres', '-tAc', query], { encoding: 'utf8' }).trim();
}
