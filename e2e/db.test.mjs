// Database-level checks of the server rules, run against the local Supabase stack:
//   npm run db:test
import { test, describe, after } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { admin, api, day, getNote, makeWav, newAthlete, newSenderKey, newAudioPath, rpc, seedCircle, seedSession, sendNote, sendText, sendVoice, setOpened, sql, uploadAudio } from './helpers.mjs';

describe('share-links: what a link reveals', () => {
  test('R2: a token gives the goal name and finish date', async () => {
    const circle = await seedCircle(await newAthlete(), { name: 'Berlin Marathon', finish_date: '2027-09-26' });
    const r = await rpc('get_circle_by_token', { p_token: circle.share_token });
    assert.equal(r.status, 200);
    assert.equal(r.json.length, 1);
    assert.equal(r.json[0].name, 'Berlin Marathon');
    assert.equal(r.json[0].finish_date, '2027-09-26');
  });

  test('R3: an unknown token gives nothing', async () => {
    const r = await rpc('get_circle_by_token', { p_token: 'nope' });
    assert.deepEqual(r.json, []);
  });

  test('R4: the link exposes no ids, notes, names or contacts', async () => {
    const circle = await seedCircle(await newAthlete());
    await sendNote(circle, 'Anna');
    const r = await rpc('get_circle_by_token', { p_token: circle.share_token });
    for (const key of Object.keys(r.json[0])) {
      assert.ok(['name', 'athlete_name', 'finish_date', 'streak_weeks', 'this_week_kept'].includes(key), `unexpected field ${key}`);
    }
    for (const table of ['circles', 'notes', 'note_contacts']) {
      const t = await api(`/rest/v1/${table}?select=*`);
      assert.ok(!t.ok || t.json.length === 0, `anon can read ${table}`);
    }
  });
});

describe('recording: sending a message with no account', () => {
  test('R2: a voice message is stored against the circle with the first name', async () => {
    const circle = await seedCircle(await newAthlete());
    const sent = await sendVoice(circle, '  Anna ');
    const note = await getNote(sent.id);
    assert.equal(note.circle_id, circle.id);
    assert.equal(note.sender_name, 'Anna');
    assert.equal(note.kind, 'voice');
    assert.equal(note.heard_at, null);
    assert.match(sent.delete_token, /^[0-9a-f]{64}$/);
    assert.notEqual(note.delete_token_hash, null);
    assert.ok(!JSON.stringify(note).includes(sent.delete_token), 'the token itself is never stored');
  });

  test('R7: a written message needs no upload', async () => {
    const circle = await seedCircle(await newAthlete());
    const sent = await sendText(circle, 'Ben', '  Proud of you. Enjoy the long one!  ');
    const note = await getNote(sent.id);
    assert.equal(note.kind, 'text');
    assert.equal(note.body, 'Proud of you. Enjoy the long one!');
    assert.equal(note.audio_path, null);
  });

  test('R7: an empty or over-long written message is refused', async () => {
    const circle = await seedCircle(await newAthlete());
    const empty = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Ben', p_body: '   ' });
    assert.match(empty.json.message, /message_empty/);
    const long = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Ben', p_body: 'x'.repeat(1001) });
    assert.equal(long.ok, false);
  });

  test('R2: no first name, nothing stored', async () => {
    const circle = await seedCircle(await newAthlete());
    const r = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: '  ', p_body: 'Hi' });
    assert.equal(r.ok, false);
    assert.match(r.json.message, /sender_name_required/);
  });

  test('a voice message needs a real circle and an upload made with its link', async () => {
    const circle = await seedCircle(await newAthlete());
    const other = await seedCircle(await newAthlete());
    const path = newAudioPath(circle);
    await uploadAudio(path, makeWav());
    const bad = await rpc('submit_message', { p_token: 'nope', p_sender_key: newSenderKey(), p_sender_name: 'Anna', p_audio_path: path, p_duration_ms: 1000 });
    assert.match(bad.json.message, /circle_not_found/);
    const noFile = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Anna', p_audio_path: newAudioPath(circle), p_duration_ms: 1000 });
    assert.match(noFile.json.message, /audio_not_found/);
    const notTheirs = await rpc('submit_message', { p_token: other.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Anna', p_audio_path: path, p_duration_ms: 1000 });
    assert.match(notTheirs.json.message, /audio_not_found/);
    const tooLong = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Anna', p_audio_path: path, p_duration_ms: 120000 });
    assert.equal(tooLong.ok, false);
    const both = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Anna', p_audio_path: path, p_duration_ms: 1000, p_body: 'hi' });
    assert.match(both.json.message, /voice_or_text/);
  });

  test('R5: uploads need a real link, only WAV, and anon cannot read them back', async () => {
    const circle = await seedCircle(await newAthlete());
    const path = newAudioPath(circle);
    assert.equal((await uploadAudio(path, makeWav())).ok, true);
    assert.equal((await uploadAudio(`inbox/${'0'.repeat(20)}/${crypto.randomUUID()}.wav`, makeWav())).ok, false, 'unknown link');
    assert.equal((await uploadAudio(`inbox/${crypto.randomUUID()}.wav`, makeWav())).ok, false, 'no link');
    assert.equal((await uploadAudio('elsewhere/x.wav', makeWav())).ok, false);
    assert.equal((await uploadAudio(newAudioPath(circle), makeWav(), { headers: { 'content-type': 'video/mp4' } })).ok, false);
    assert.equal((await api(`/storage/v1/object/notes/${path}`)).ok, false);
    assert.equal((await uploadAudio(path, makeWav(), { headers: { 'x-upsert': 'true' } })).ok, false);
  });

  test('R5: at most 20 uploads an hour per link', async () => {
    const circle = await seedCircle(await newAthlete());
    for (let i = 0; i < 20; i++) assert.equal((await uploadAudio(newAudioPath(circle), makeWav(0.1))).ok, true, `upload ${i + 1}`);
    assert.equal((await uploadAudio(newAudioPath(circle), makeWav(0.1))).ok, false);
  });

  test('R8: at most 30 messages an hour per circle', async () => {
    const circle = await seedCircle(await newAthlete());
    for (let i = 0; i < 30; i++) await sendText(circle, 'Anna', `Message ${i}`);
    const r = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Anna', p_body: 'one more' });
    assert.match(r.json.message, /too_many_messages/);
  });

  test('R3: contacts are no longer collected, and the old entry points are closed', async () => {
    const circle = await seedCircle(await newAthlete());
    const id = await sendNote(circle);
    assert.equal((await rpc('add_note_contact', { p_note_id: id, p_contact: 'a@b.c' })).ok, false);
    const path = newAudioPath(circle);
    await uploadAudio(path, makeWav());
    assert.equal((await rpc('submit_note', { p_token: circle.share_token, p_sender_name: 'Anna', p_audio_path: path, p_duration_ms: 1000 })).ok, false);
    const r = await api(`/rest/v1/note_contacts?select=*`);
    assert.ok(!r.ok || r.json.length === 0);
  });

  test('R9: a sender sees when their message was opened, and nothing else', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const first = await sendText(circle, 'Anna');
    const second = await sendText(circle, 'Anna', 'Another');
    await rpc('mark_note_heard', { p_note_id: first.id }, { token: a.token });
    const r = await rpc('my_sent_messages', { p_delete_tokens: [first.delete_token, second.delete_token, 'f'.repeat(64)] });
    assert.equal(r.ok, true);
    assert.equal(r.json.length, 2);
    const byToken = Object.fromEntries(r.json.map((m) => [m.delete_token, m]));
    assert.notEqual(byToken[first.delete_token].opened_at, null);
    assert.equal(byToken[second.delete_token].opened_at, null);
    assert.deepEqual(Object.keys(r.json[0]).sort(),
      ['created_at', 'delete_token', 'email_asked', 'opened_at', 'reply_body', 'reply_duration_ms', 'reply_kind', 'thanked_at']);
  });

  test('R10: a sender removes their message with its token; the audio is queued for removal', async () => {
    const circle = await seedCircle(await newAthlete());
    const sent = await sendVoice(circle);
    const { audio_path } = await getNote(sent.id);
    assert.equal((await rpc('remove_my_message', { p_delete_token: 'f'.repeat(64) })).json, false);
    assert.ok(await getNote(sent.id));
    assert.equal((await rpc('remove_my_message', { p_delete_token: sent.delete_token })).json, true);
    assert.equal(await getNote(sent.id), undefined);
    const queued = await admin(`/rest/v1/rpc/audio_to_purge`, { method: 'POST', body: {} });
    assert.ok(queued.json.some((r) => r.path === audio_path));
    assert.equal((await rpc('audio_to_purge', {})).ok, false, 'anon cannot see the queue');
  });
});

describe('circles: athlete access', () => {
  const asAthlete = (a) => ({ token: a.token });
  const create = (a, body) =>
    api('/rest/v1/circles', { ...asAthlete(a), method: 'POST', body, headers: { prefer: 'return=representation' } });

  test('R1 + share-links R1: an athlete creates a circle and gets a share token', async () => {
    const a = await newAthlete();
    const r = await create(a, { name: 'Berlin Marathon', finish_date: '2027-09-26' });
    assert.equal(r.status, 201);
    assert.equal(r.json[0].owner_id, a.id);
    assert.match(r.json[0].share_token, /^[0-9a-f]{20}$/);
    const viaLink = await rpc('get_circle_by_token', { p_token: r.json[0].share_token });
    assert.equal(viaLink.json[0].name, 'Berlin Marathon');
  });

  test('R1: no name, no date or a past date creates nothing', async () => {
    const a = await newAthlete();
    assert.equal((await create(a, { name: '  ', finish_date: '2027-09-26' })).ok, false);
    assert.equal((await create(a, { name: 'Goal' })).ok, false);
    assert.equal((await create(a, { name: 'Goal', finish_date: '2020-01-01' })).ok, false);
    assert.deepEqual((await api('/rest/v1/circles', asAthlete(a))).json, []);
  });

  test('R1: an athlete cannot create a circle for someone else, and anon cannot create one', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    assert.equal((await create(a, { name: 'Goal', finish_date: '2027-09-26', owner_id: b.id })).ok, false);
    assert.equal((await api('/rest/v1/circles', { method: 'POST', body: { name: 'Goal', finish_date: '2027-09-26' } })).ok, false);
  });

  test('R3: several circles per athlete; each athlete sees only their own circles and notes', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const marathon = (await create(a, { name: 'Marathon', finish_date: '2027-09-26' })).json[0];
    const triathlon = (await create(a, { name: 'Triathlon', finish_date: '2027-07-01' })).json[0];
    const other = (await create(b, { name: 'Ultra', finish_date: '2027-10-01' })).json[0];
    assert.notEqual(marathon.share_token, triathlon.share_token);
    await sendNote(marathon, 'Anna');
    await sendNote(other, 'Ben');

    const circlesA = (await api('/rest/v1/circles?order=name', asAthlete(a))).json;
    assert.deepEqual(circlesA.map((c) => c.name), ['Marathon', 'Triathlon']);
    const notesA = (await api('/rest/v1/notes?select=sender_name', asAthlete(a))).json;
    assert.deepEqual(notesA.map((n) => n.sender_name), ['Anna']);
    const notesB = (await api('/rest/v1/notes?select=sender_name', asAthlete(b))).json;
    assert.deepEqual(notesB.map((n) => n.sender_name), ['Ben']);
  });

  test('the athlete reads written messages but never the delete token', async () => {
    const a = await newAthlete();
    const circle = (await create(a, { name: 'Marathon', finish_date: '2027-09-26' })).json[0];
    await sendText(circle, 'Anna', 'See you at the finish');
    const notes = (await api('/rest/v1/notes?select=sender_name,kind,body', asAthlete(a))).json;
    assert.deepEqual(notes, [{ sender_name: 'Anna', kind: 'text', body: 'See you at the finish' }]);
    assert.equal((await api('/rest/v1/notes?select=delete_token_hash', asAthlete(a))).ok, false);
  });

  test('R5: the athlete deletes a goal with everything in it; nobody else can', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a);
    await seedSession(circle, 1);
    const voice = await sendVoice(circle);
    const { audio_path } = await getNote(voice.id);
    assert.equal((await rpc('delete_circle', { p_circle_id: circle.id }, asAthlete(b))).ok, false);
    assert.equal((await rpc('delete_circle', { p_circle_id: circle.id })).ok, false);
    assert.equal((await rpc('delete_circle', { p_circle_id: circle.id }, asAthlete(a))).ok, true);
    assert.deepEqual((await admin(`/rest/v1/circles?id=eq.${circle.id}`)).json, []);
    assert.deepEqual((await admin(`/rest/v1/notes?circle_id=eq.${circle.id}`)).json, []);
    assert.deepEqual((await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}`)).json, []);
    const queued = await admin(`/rest/v1/rpc/audio_to_purge`, { method: 'POST', body: {} });
    assert.ok(queued.json.some((r) => r.path === audio_path));
  });

  test('R6: the athlete removes a message from their circle; nobody else can', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a);
    const sent = await sendText(circle, 'Someone');
    assert.equal((await rpc('remove_note', { p_note_id: sent.id }, asAthlete(b))).ok, false);
    assert.equal((await rpc('remove_note', { p_note_id: sent.id })).ok, false);
    assert.ok(await getNote(sent.id));
    assert.equal((await rpc('remove_note', { p_note_id: sent.id }, asAthlete(a))).ok, true);
    assert.equal(await getNote(sent.id), undefined);
  });

  test('share-links R5: a new link replaces the old one, owner only', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a);
    assert.equal((await rpc('new_share_token', { p_circle_id: circle.id }, asAthlete(b))).ok, false);
    const r = await rpc('new_share_token', { p_circle_id: circle.id }, asAthlete(a));
    assert.match(r.json, /^[0-9a-f]{20}$/);
    assert.deepEqual((await rpc('get_circle_by_token', { p_token: circle.share_token })).json, []);
    assert.equal((await rpc('get_circle_by_token', { p_token: r.json })).json.length, 1);
  });

  test('R7: "your own link" moves the goal to another browser; it is readable by the owner only', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = (await create(a, { name: 'Marathon', finish_date: '2027-09-26' })).json[0];
    assert.match(circle.owner_token, /^[0-9a-f]{64}$/);
    assert.deepEqual((await api('/rest/v1/circles?select=owner_token', asAthlete(b))).json, []);
    assert.equal((await rpc('claim_circle', { p_owner_token: circle.owner_token })).ok, false, 'anon cannot claim');
    assert.equal((await rpc('claim_circle', { p_owner_token: 'f'.repeat(64) }, asAthlete(b))).ok, false);
    assert.equal((await rpc('claim_circle', { p_owner_token: circle.owner_token }, asAthlete(b))).json, circle.id);
    assert.deepEqual((await api('/rest/v1/circles?select=name', asAthlete(b))).json, [{ name: 'Marathon' }]);
    assert.deepEqual((await api('/rest/v1/circles?select=name', asAthlete(a))).json, []);
  });
});

describe('clean-up and measurement', () => {
  test('events count what happens, with no names or content, and nobody can read them through the API', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    await rpc('log_link_opened', { p_token: circle.share_token });
    await rpc('log_link_opened', { p_token: 'nope' });
    const sent = await sendText(circle, 'Anna', 'secret words');
    await sendVoice(circle, 'Ben');
    await rpc('mark_note_heard', { p_note_id: sent.id }, { token: a.token });
    await rpc('remove_my_message', { p_delete_token: sent.delete_token });
    const events = (await admin(`/rest/v1/events?circle_id=eq.${circle.id}&order=id`)).json;
    assert.deepEqual(events.map((e) => e.kind), ['circle_created', 'link_opened', 'message_sent_text', 'message_sent_voice', 'message_opened', 'message_removed']);
    assert.deepEqual(Object.keys(events[0]).sort(), ['circle_id', 'created_at', 'from_circle_id', 'id', 'kind', 'source']);
    for (const token of [undefined, a.token]) {
      const r = await api('/rest/v1/events?select=*', { token });
      assert.ok(!r.ok || r.json.length === 0);
    }
  });

  test('idle anonymous accounts that own nothing are removed after 30 days; owners are kept', async () => {
    const [idle, owner, fresh] = [await newAthlete(), await newAthlete(), await newAthlete()];
    await seedCircle(owner);
    sql(`update auth.users set created_at = now() - interval '40 days', last_sign_in_at = now() - interval '40 days' where id in ('${idle.id}', '${owner.id}')`);
    assert.equal((await rpc('delete_idle_anonymous_users', {})).ok, false, 'anon cannot run it');
    assert.equal((await rpc('delete_idle_anonymous_users', {}, { token: idle.token })).ok, false, 'athletes cannot run it');
    const r = await admin('/rest/v1/rpc/delete_idle_anonymous_users', { method: 'POST', body: {} });
    assert.ok(r.json >= 1);
    const left = sql(`select string_agg(id::text, ',') from auth.users where id in ('${idle.id}', '${owner.id}', '${fresh.id}')`).split(',');
    assert.deepEqual(left.sort(), [owner.id, fresh.id].sort());
  });

  test('uploads never attached to a message are purged after a day', async () => {
    const circle = await seedCircle(await newAthlete());
    const path = newAudioPath(circle);
    await uploadAudio(path, makeWav());
    const purge = async () => (await admin('/rest/v1/rpc/audio_to_purge', { method: 'POST', body: {} })).json.map((r) => r.path);
    assert.ok(!(await purge()).includes(path));
    sql(`update storage.objects set created_at = now() - interval '2 days' where name = '${path}'`);
    assert.ok((await purge()).includes(path));
    const attached = await sendVoice(circle);
    const { audio_path } = await getNote(attached.id);
    sql(`update storage.objects set created_at = now() - interval '2 days' where name = '${audio_path}'`);
    assert.ok(!(await purge()).includes(audio_path), 'audio of a live message stays');
  });
});

describe('morning nudge', () => {
  const sub = (n) => ({ p_endpoint: `https://push.example.com/${n}-${crypto.randomUUID()}`, p_p256dh: 'BKey', p_auth: 'auth', p_time_zone: 'UTC' });
  const utcToday = () => new Date().toISOString().slice(0, 10);
  const at = (hour) => `${utcToday()}T${String(hour).padStart(2, '0')}:30:00Z`;
  const due = async (hour) => (await admin('/rest/v1/rpc/nudges_due', { method: 'POST', body: { p_now: at(hour) } })).json;

  test('R1: an athlete turns the nudge on; only they see it; anon cannot', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const s = sub('a');
    assert.equal((await rpc('save_push_subscription', s, { token: a.token })).ok, true);
    assert.equal((await rpc('save_push_subscription', { ...sub('x'), p_time_zone: 'Mars/Olympus' }, { token: a.token })).ok, false);
    assert.equal((await rpc('save_push_subscription', sub('y'))).ok, false);
    assert.equal((await api('/rest/v1/push_subscriptions?select=endpoint', { token: a.token })).json[0].endpoint, s.p_endpoint);
    assert.deepEqual((await api('/rest/v1/push_subscriptions?select=endpoint', { token: b.token })).json, []);
    assert.equal((await api('/rest/v1/push_subscriptions?select=p256dh', { token: a.token })).ok, false, 'keys stay server-side');
    assert.equal((await rpc('nudges_due', {}, { token: a.token })).ok, false);
  });

  test('R2: due in the morning of a training day with messages waiting, once a day', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a, { finish_date: '2030-01-01' });
    const s = sub('b');
    await rpc('save_push_subscription', s, { token: a.token });
    const mineDue = async (hour) => (await due(hour)).filter((r) => r.endpoint === s.p_endpoint);
    const today = await admin('/rest/v1/sessions', { method: 'POST', body: { circle_id: circle.id, day: utcToday(), kind: 'long', minutes: 75 }, headers: { prefer: 'return=representation' } });
    assert.deepEqual(await mineDue(7), [], 'no messages yet');
    await sendText(circle, 'Anna', 'Hi', { sessionId: today.json[0].id });
    await sendText(circle, 'Ben', 'Any time');
    assert.deepEqual(await mineDue(6), [], 'too early');
    assert.deepEqual(await mineDue(13), [], 'too late');
    const [row] = await mineDue(7);
    assert.deepEqual([row.goal, row.kind, row.waiting, row.local_day], ['My first 10K', 'long', 2, utcToday()]);
    await admin('/rest/v1/rpc/nudge_sent', { method: 'POST', body: { p_subscription_id: row.subscription_id, p_local_day: row.local_day } });
    assert.deepEqual(await mineDue(8), [], 'once a day');
  });

  test('keys: the public key is readable by anyone, only the server stores a pair, the first pair stays', async () => {
    assert.equal((await rpc('korda_save_vapid', { p_public: 'pub', p_private: 'priv' })).ok, false);
    const a = await newAthlete();
    assert.equal((await rpc('korda_save_vapid', { p_public: 'pub', p_private: 'priv' }, { token: a.token })).ok, false);
    assert.equal((await rpc('korda_cron_settings', {}, { token: a.token })).ok, false, 'private key stays server-side');
    const before = (await rpc('vapid_public_key', {})).json;
    await admin('/rest/v1/rpc/korda_save_vapid', { method: 'POST', body: { p_public: 'pub-1', p_private: 'priv-1' } });
    await admin('/rest/v1/rpc/korda_save_vapid', { method: 'POST', body: { p_public: 'pub-2', p_private: 'priv-2' } });
    const key = (await rpc('vapid_public_key', {})).json;
    assert.equal(key, before ?? 'pub-1');
    const [settings] = (await admin('/rest/v1/rpc/korda_cron_settings', { method: 'POST', body: {} })).json;
    assert.equal(settings.vapid_public, key);
  });

  test('R2: no nudge on a rest day', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = sub('c');
    await rpc('save_push_subscription', s, { token: a.token });
    await sendText(circle, 'Anna');
    assert.deepEqual((await due(7)).filter((r) => r.endpoint === s.p_endpoint), []);
  });
});

describe('session-playback: audio access', () => {
  test('R3: the owner can download a note; another athlete and anon cannot', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a);
    const note = await getNote(await sendNote(circle, 'Anna'));
    const path = `/storage/v1/object/authenticated/notes/${note.audio_path}`;

    const mine = await fetch(`http://127.0.0.1:54321${path}`, { headers: { authorization: `Bearer ${a.token}` } });
    assert.equal(mine.status, 200);
    assert.equal(Buffer.from(await mine.arrayBuffer()).subarray(0, 4).toString(), 'RIFF');

    assert.equal((await api(path, { token: b.token })).ok, false);
    assert.equal((await api(path)).ok, false);

    const signed = await api(`/storage/v1/object/sign/notes/${note.audio_path}`, { token: a.token, method: 'POST', body: { expiresIn: 60 } });
    assert.equal(signed.ok, true);
    const signedForB = await api(`/storage/v1/object/sign/notes/${note.audio_path}`, { token: b.token, method: 'POST', body: { expiresIn: 60 } });
    assert.equal(signedForB.ok, false);
  });
});

describe('heard-tracking: marking a note heard', () => {
  const mark = (athlete, id, heardAt) =>
    rpc('mark_note_heard', heardAt ? { p_note_id: id, p_heard_at: heardAt } : { p_note_id: id }, athlete ? { token: athlete.token } : {});

  test('R1 + R3: the owner marks a note heard and the time it was heard is kept', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const id = await sendNote(circle, 'Anna', { createdAt: new Date(Date.now() - 3600e3).toISOString() });
    const heardAt = new Date(Date.now() - 5 * 60e3).toISOString(); // heard 5 minutes ago, synced now
    const r = await mark(a, id, heardAt);
    assert.equal(r.ok, true);
    assert.equal(new Date((await getNote(id)).heard_at).toISOString(), heardAt);
  });

  test('R4: another athlete or a supporter cannot mark it', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const id = await sendNote(await seedCircle(a));
    assert.equal((await mark(b, id)).ok, false);
    assert.equal((await mark(null, id)).ok, false);
    assert.equal((await getNote(id)).heard_at, null);
    // and nobody can write heard_at directly
    const direct = await api(`/rest/v1/notes?id=eq.${id}`, { token: b.token, method: 'PATCH', body: { heard_at: new Date().toISOString() } });
    const directOwner = await api(`/rest/v1/notes?id=eq.${id}`, { token: a.token, method: 'PATCH', body: { heard_at: new Date().toISOString() } });
    assert.equal(direct.ok, false);
    assert.equal(directOwner.ok, false);
    assert.equal((await getNote(id)).heard_at, null);
  });

  test('R4: marking again keeps the first time', async () => {
    const a = await newAthlete();
    const id = await sendNote(await seedCircle(a), 'Anna', { createdAt: new Date(Date.now() - 3600e3).toISOString() });
    const first = new Date(Date.now() - 30 * 60e3).toISOString();
    await mark(a, id, first);
    const again = await mark(a, id, new Date(Date.now() - 60e3).toISOString());
    assert.equal(again.ok, true);
    assert.equal(new Date((await getNote(id)).heard_at).toISOString(), first);
  });

  test('a heard time cannot be in the future or before the note existed', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const future = await sendNote(circle);
    await mark(a, future, new Date(Date.now() + 3600e3).toISOString());
    assert.ok(Math.abs(new Date((await getNote(future)).heard_at) - Date.now()) < 10_000);
    const past = await sendNote(circle);
    await mark(a, past, '2001-01-01T00:00:00Z');
    const n = await getNote(past);
    assert.equal(n.heard_at, n.created_at);
  });
});

describe('streak: one shared streak per circle', () => {
  const WEEK = 7 * 24 * 3600e3;
  const weeksAgo = (n) => new Date(Date.now() - n * WEEK).toISOString();
  /** A message the athlete opened at `at` (now by default). */
  const opened = async (circle, name, at = new Date().toISOString()) => setOpened(await sendNote(circle, name), at);
  const streakOf = async (circle) => {
    const [row] = (await rpc('get_circle_by_token', { p_token: circle.share_token })).json;
    return { weeks: row.streak_weeks, kept: row.this_week_kept };
  };
  /** The internal function with a fixed "today", through the service role. */
  const streakOn = async (circle, today) => {
    const r = await admin('/rest/v1/rpc/circle_streak', { method: 'POST', body: { p_circle_id: circle.id, p_today: today } });
    return { weeks: r.json[0].streak_weeks, kept: r.json[0].this_week_kept };
  };

  test('R1: notes from different people in three weeks running make a streak of 3', async () => {
    const circle = await seedCircle(await newAthlete());
    await opened(circle, 'Anna', weeksAgo(2));
    await opened(circle, 'Ben', weeksAgo(1));
    await opened(circle, 'Anna');
    assert.deepEqual(await streakOf(circle), { weeks: 3, kept: true });
  });

  test('R1: three notes in the same week make a streak of 1', async () => {
    const circle = await seedCircle(await newAthlete());
    for (const name of ['Anna', 'Ben', 'Anna']) await opened(circle, name);
    assert.deepEqual(await streakOf(circle), { weeks: 1, kept: true });
  });

  test('R2: no note yet this week keeps the streak alive, reported as not yet kept', async () => {
    const circle = await seedCircle(await newAthlete());
    await opened(circle, 'Anna', weeksAgo(2));
    await opened(circle, 'Ben', weeksAgo(1));
    assert.deepEqual(await streakOf(circle), { weeks: 2, kept: false });
  });

  test('R2: a whole week with no note breaks it', async () => {
    const circle = await seedCircle(await newAthlete());
    await opened(circle, 'Anna', weeksAgo(3));
    await opened(circle, 'Ben', weeksAgo(2));
    assert.deepEqual(await streakOf(circle), { weeks: 0, kept: false });
  });

  test('R2: a streak restarts after a gap', async () => {
    const circle = await seedCircle(await newAthlete());
    await opened(circle, 'Anna', weeksAgo(4));
    await opened(circle, 'Anna', weeksAgo(3));
    await opened(circle, 'Ben', weeksAgo(1));
    await opened(circle, 'Ben');
    assert.deepEqual(await streakOf(circle), { weeks: 2, kept: true });
  });

  test('R1: messages sent but not opened do not count', async () => {
    const circle = await seedCircle(await newAthlete());
    await sendNote(circle, 'Anna');
    await sendText(circle, 'Ben');
    assert.deepEqual(await streakOf(circle), { weeks: 0, kept: false });
  });

  test('R2: a circle with no notes has no streak', async () => {
    const circle = await seedCircle(await newAthlete());
    assert.deepEqual(await streakOf(circle), { weeks: 0, kept: false });
  });

  test('R1: weeks run Monday to Sunday in UTC', async () => {
    const circle = await seedCircle(await newAthlete());
    await opened(circle, 'Anna', '2026-11-15T23:59:59Z'); // Sunday: week of 9 Nov
    await opened(circle, 'Ben', '2026-11-16T00:00:00Z');  // Monday: week of 16 Nov
    assert.deepEqual(await streakOn(circle, '2026-11-16'), { weeks: 2, kept: true });
    assert.deepEqual(await streakOn(circle, '2026-11-22'), { weeks: 2, kept: true });  // Sunday, same week
    assert.deepEqual(await streakOn(circle, '2026-11-23'), { weeks: 2, kept: false }); // Monday, new week opens
    assert.deepEqual(await streakOn(circle, '2026-11-29'), { weeks: 2, kept: false }); // still open on Sunday
    assert.deepEqual(await streakOn(circle, '2026-11-30'), { weeks: 0, kept: false }); // a week passed empty
    assert.deepEqual(await streakOn(circle, '2026-11-15'), { weeks: 1, kept: true });  // before the second note's week
  });

  test('R3: nothing is computed or returned per sender', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    await opened(circle, 'Anna');
    const link = (await rpc('get_circle_by_token', { p_token: circle.share_token })).json[0];
    assert.deepEqual(Object.keys(link).sort(), ['athlete_name', 'finish_date', 'name', 'streak_weeks', 'this_week_kept']);
    const mine = (await rpc('my_circle_streaks', {}, { token: a.token })).json[0];
    assert.deepEqual(Object.keys(mine).sort(), ['circle_id', 'streak_weeks', 'this_week_kept']);
  });

  test('R4: the athlete gets the streak of their own circles only; the internal function is closed', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const mine = await seedCircle(a);
    const theirs = await seedCircle(b);
    await opened(mine, 'Anna', weeksAgo(1));
    await opened(mine, 'Ben');
    await opened(theirs, 'Chloé');
    const r = await rpc('my_circle_streaks', {}, { token: a.token });
    assert.deepEqual(r.json, [{ circle_id: mine.id, streak_weeks: 2, this_week_kept: true }]);
    assert.equal((await rpc('my_circle_streaks', {})).ok, false);
    assert.equal((await rpc('circle_streak', { p_circle_id: theirs.id }, { token: a.token })).ok, false);
    assert.equal((await rpc('circle_streak', { p_circle_id: theirs.id })).ok, false);
  });
});

describe('plan: sessions and messages left for a day', () => {
  const as = (a) => ({ token: a.token });
  const WEEK = [null, { kind: 'hard', minutes: 45 }, null, { kind: 'easy', minutes: 30 }, null, null, { kind: 'long', minutes: 75 }];
  const plan = async (circle) => (await rpc('get_plan_by_token', { p_token: circle.share_token })).json;
  const mine = async (a, circle) => (await api(`/rest/v1/sessions?circle_id=eq.${circle.id}&order=day`, as(a))).json;

  test('R1: a usual week fills the calendar, three sessions a week, all the way to the finish day', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a, { finish_date: day(200) });
    const r = await rpc('set_usual_week', { p_circle_id: circle.id, p_week: WEEK, p_from: day(0) }, as(a));
    assert.equal(r.ok, true);
    const sessions = await mine(a, circle);
    assert.equal(sessions.length, r.json);
    assert.ok(sessions.length >= 84 && sessions.length <= 87, `got ${sessions.length}`);
    assert.ok(sessions.at(-1).day > day(193) && sessions.at(-1).day <= day(200), `last ${sessions.at(-1).day}`);
    for (const s of sessions) {
      const isodow = (new Date(s.day + 'T00:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
      assert.deepEqual({ kind: s.kind, minutes: s.minutes }, WEEK[isodow]);
    }
  });

  test('R1: the plan stops at the finish day', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a, { finish_date: day(9) });
    await rpc('set_usual_week', { p_circle_id: circle.id, p_week: WEEK.map(() => ({ kind: 'easy', minutes: 20 })), p_from: day(0) }, as(a));
    const sessions = await mine(a, circle);
    assert.equal(sessions.length, 10);
    assert.equal(sessions.at(-1).day, day(9));
  });

  test('R2: one day can be added, changed and taken off', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const id = (await rpc('set_session', { p_circle_id: circle.id, p_day: day(2), p_kind: 'hard', p_minutes: 45 }, as(a))).json;
    const same = (await rpc('set_session', { p_circle_id: circle.id, p_day: day(2), p_kind: 'long', p_minutes: 90 }, as(a))).json;
    assert.equal(same, id);
    assert.deepEqual((await mine(a, circle)).map((s) => [s.day, s.kind, s.minutes]), [[day(2), 'long', 90]]);
    assert.equal((await rpc('set_session', { p_circle_id: circle.id, p_day: day(3), p_kind: 'sprint', p_minutes: 45 }, as(a))).ok, false);
    await rpc('remove_session', { p_session_id: id }, as(a));
    assert.deepEqual(await mine(a, circle), []);
  });

  test('R3: only the owner can change or read a plan directly', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 1);
    assert.equal((await rpc('set_session', { p_circle_id: circle.id, p_day: day(2), p_kind: 'easy', p_minutes: 30 }, as(b))).ok, false);
    assert.equal((await rpc('set_usual_week', { p_circle_id: circle.id, p_week: WEEK, p_from: day(0) }, as(b))).ok, false);
    assert.equal((await rpc('set_session', { p_circle_id: circle.id, p_day: day(2), p_kind: 'easy', p_minutes: 30 })).ok, false);
    await rpc('remove_session', { p_session_id: s.id }, as(b));
    assert.equal((await mine(a, circle)).length, 1);
    assert.deepEqual(await mine(b, circle), []);
    const direct = await api('/rest/v1/sessions', { ...as(a), method: 'POST', body: { circle_id: circle.id, day: day(5), kind: 'easy', minutes: 30 } });
    assert.equal(direct.ok, false);
    const anon = await api('/rest/v1/sessions?select=*');
    assert.ok(!anon.ok || anon.json.length === 0);
  });

  test('R4: the link shows upcoming sessions with how many messages each has, never from whom', async () => {
    const circle = await seedCircle(await newAthlete());
    await seedSession(circle, -5, 'easy', 30);
    const hard = await seedSession(circle, 1, 'hard', 45);
    const long = await seedSession(circle, 4, 'long', 75);
    await seedSession(circle, 70, 'easy', 30);
    await seedSession(circle, 400, 'easy', 30); // after the finish day
    await sendNote(circle, 'Anna', { sessionId: long.id });
    await sendNote(circle, 'Mum', { sessionId: long.id });
    await sendNote(circle, 'Ben');
    const rows = await plan(circle);
    assert.deepEqual(rows.map((r) => [r.day, r.kind, r.minutes, r.messages]), [[day(1), 'hard', 45, 0], [day(4), 'long', 75, 2], [day(70), 'easy', 30, 0]]);
    assert.deepEqual(Object.keys(rows[0]).sort(), ['day', 'id', 'kind', 'messages', 'minutes']);
    assert.equal(rows[0].id, hard.id);
    assert.deepEqual((await rpc('get_plan_by_token', { p_token: 'nope' })).json, []);
  });

  test('R4: an opened message no longer counts on the link', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 1);
    const id = await sendNote(circle, 'Anna', { sessionId: s.id });
    await rpc('mark_note_heard', { p_note_id: id }, as(a));
    assert.equal((await plan(circle))[0].messages, 0);
  });

  test('recording R6: a message is stored for the chosen session, or for any time', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 2, 'hard', 45);
    const forDay = await sendNote(circle, 'Anna', { sessionId: s.id });
    const anyTime = await sendNote(circle, 'Ben');
    assert.equal((await getNote(forDay)).session_id, s.id);
    assert.equal((await getNote(anyTime)).session_id, null);
    const seen = (await api(`/rest/v1/notes?select=sender_name,session_id&order=created_at`, as(a))).json;
    assert.deepEqual(seen, [{ sender_name: 'Anna', session_id: s.id }, { sender_name: 'Ben', session_id: null }]);
  });

  test("recording R6: a message cannot be left for another circle's session", async () => {
    const circle = await seedCircle(await newAthlete());
    const other = await seedSession(await seedCircle(await newAthlete()), 2);
    const r = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Anna', p_body: 'Hi', p_session_id: other.id });
    assert.match(r.json.message, /session_not_found/);
  });

  test('R2: taking a day off, or changing the usual week, keeps the messages', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    await rpc('set_usual_week', { p_circle_id: circle.id, p_week: WEEK.map(() => ({ kind: 'easy', minutes: 30 })), p_from: day(0) }, as(a));
    const sessions = await mine(a, circle);
    const tueOrLater = sessions.find((s) => (new Date(s.day + 'T00:00:00Z').getUTCDay() + 6) % 7 === 1);
    const wed = sessions.find((s) => (new Date(s.day + 'T00:00:00Z').getUTCDay() + 6) % 7 === 2);
    const kept = await sendNote(circle, 'Anna', { sessionId: tueOrLater.id });
    const moved = await sendNote(circle, 'Ben', { sessionId: wed.id });
    await rpc('set_usual_week', { p_circle_id: circle.id, p_week: WEEK, p_from: day(0) }, as(a)); // Tuesday stays, Wednesday becomes rest
    assert.equal((await getNote(kept)).session_id, tueOrLater.id);
    assert.equal((await getNote(moved)).session_id, null);
    await rpc('remove_session', { p_session_id: tueOrLater.id }, as(a));
    assert.equal((await getNote(kept)).session_id, null);
  });

  test('R6: a plan brought in replaces the plan from today, keeping messages on days that stay', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a, { finish_date: day(30) });
    const past = await seedSession(circle, -3, 'easy', 30);
    const stays = await seedSession(circle, 2, 'easy', 30);
    const goes = await seedSession(circle, 3, 'hard', 45);
    const kept = await sendNote(circle, 'Anna', { sessionId: stays.id });
    const moved = await sendNote(circle, 'Ben', { sessionId: goes.id });
    const r = await rpc('import_plan', {
      p_circle_id: circle.id, p_from: day(0),
      p_sessions: [
        { day: day(2), kind: 'long', minutes: 110 },
        { day: day(5), kind: 'hard', minutes: 45 },
        { day: day(5), kind: 'easy', minutes: 30 },
        { day: day(40), kind: 'easy', minutes: 30 }, // after the finish day
      ],
    }, as(a));
    assert.equal(r.ok, true, JSON.stringify(r.json));
    assert.equal(r.json, 2);
    const sessions = await mine(a, circle);
    assert.deepEqual(sessions.map((s) => [s.day, s.kind, s.minutes]), [[day(-3), 'easy', 30], [day(2), 'long', 110], [day(5), 'easy', 30]]);
    assert.equal(sessions[0].id, past.id);
    assert.equal(sessions[1].id, stays.id);
    assert.equal((await getNote(kept)).session_id, stays.id);
    assert.equal((await getNote(moved)).session_id, null);
  });

  test('R6: bringing in nothing in range changes nothing, and only the owner can bring in a plan', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a, { finish_date: day(30) });
    await seedSession(circle, 2, 'easy', 30);
    const empty = await rpc('import_plan', { p_circle_id: circle.id, p_from: day(0), p_sessions: [{ day: day(60), kind: 'easy', minutes: 30 }] }, as(a));
    assert.equal(empty.ok, false);
    assert.match(empty.json.message, /nothing_to_import/);
    const bad = await rpc('import_plan', { p_circle_id: circle.id, p_from: day(0), p_sessions: [{ day: day(3), kind: 'sprint', minutes: 30 }] }, as(a));
    assert.equal(bad.ok, false);
    const other = await rpc('import_plan', { p_circle_id: circle.id, p_from: day(0), p_sessions: [{ day: day(3), kind: 'easy', minutes: 30 }] }, as(b));
    assert.equal(other.ok, false);
    const anon = await rpc('import_plan', { p_circle_id: circle.id, p_from: day(0), p_sessions: [{ day: day(3), kind: 'easy', minutes: 30 }] });
    assert.equal(anon.ok, false);
    assert.deepEqual((await mine(a, circle)).map((s) => s.day), [day(2)]);
  });

  test('circles R1: the athlete gives a first name with the goal, and the link shows it', async () => {
    const a = await newAthlete();
    const r = await api('/rest/v1/circles', { ...as(a), method: 'POST', body: { name: 'A long ride', finish_date: '2027-05-01', athlete_name: 'Sam' }, headers: { prefer: 'return=representation' } });
    assert.equal(r.status, 201);
    const link = (await rpc('get_circle_by_token', { p_token: r.json[0].share_token })).json[0];
    assert.equal(link.athlete_name, 'Sam');
  });
});

describe('message-safety: the athlete stays in control', () => {
  const as = (a) => ({ token: a.token });
  const plan = async (circle) => (await rpc('get_plan_by_token', { p_token: circle.share_token })).json;
  const readNotes = async (a, circle) =>
    (await api(`/rest/v1/notes?circle_id=eq.${circle.id}&select=id,sender_name,hidden_at&order=created_at`, as(a))).json;

  test('R1: the athlete hides a message and brings it back; it stops counting on the link and in the nudge while hidden', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 1);
    const sent = await sendText(circle, 'Anna', 'Hi', { sessionId: s.id });
    assert.equal((await plan(circle))[0].messages, 1);
    assert.equal((await rpc('hide_note', { p_note_id: sent.id }, as(a))).ok, true);
    const [note] = await readNotes(a, circle);
    assert.notEqual(note.hidden_at, null, 'the athlete sees it is hidden');
    assert.equal((await plan(circle))[0].messages, 0);
    const due = sql(`select count(*) from public.nudges_due(now() + interval '1 day') where goal = '${circle.name}'`);
    assert.equal(due, '0', 'a hidden message does not make a morning nudge');
    assert.equal((await rpc('hide_note', { p_note_id: sent.id, p_hidden: false }, as(a))).ok, true);
    assert.equal((await readNotes(a, circle))[0].hidden_at, null);
    assert.equal((await plan(circle))[0].messages, 1);
  });

  test('R1: only the owner can hide a message', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a);
    const sent = await sendText(circle, 'Anna');
    assert.equal((await rpc('hide_note', { p_note_id: sent.id }, as(b))).ok, false);
    assert.equal((await rpc('hide_note', { p_note_id: sent.id })).ok, false);
    assert.equal((await getNote(sent.id)).hidden_at, null);
  });

  test('R2: removing a sender takes every message from that browser and keeps it out, even after a new link', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const troll = newSenderKey();
    const first = await sendText(circle, 'Bob', 'one', { senderKey: troll });
    await sendVoice(circle, 'Bobby', { senderKey: troll });
    const friend = await sendText(circle, 'Anna', 'Go well');
    const removed = await rpc('remove_sender', { p_note_id: first.id }, as(a));
    assert.equal(removed.json, 2);
    assert.deepEqual((await readNotes(a, circle)).map((n) => n.id), [friend.id]);
    const audio = sql(`select count(*) from public.audio_to_delete where path like 'inbox/${circle.share_token}/%'`);
    assert.equal(audio, '1', 'their audio is queued for removal');

    const again = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: troll, p_sender_name: 'Rob', p_body: 'hi' });
    assert.match(again.json.message, /sender_removed/);
    const token = (await rpc('new_share_token', { p_circle_id: circle.id }, as(a))).json;
    const afterNewLink = await rpc('submit_message', { p_token: token, p_sender_key: troll, p_sender_name: 'Rob', p_body: 'hi' });
    assert.match(afterNewLink.json.message, /sender_removed/);
    await sendText({ ...circle, share_token: token }, 'Anna', 'Still here');
  });

  test('R2: the athlete sees whom they removed (name only) and can let them back in; nobody else can', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a);
    const key = newSenderKey();
    const sent = await sendText(circle, 'Bob', 'hi', { senderKey: key });
    assert.equal((await rpc('remove_sender', { p_note_id: sent.id }, as(b))).ok, false);
    assert.equal((await rpc('remove_sender', { p_note_id: sent.id })).ok, false);
    await rpc('remove_sender', { p_note_id: sent.id }, as(a));

    const list = (await api(`/rest/v1/blocked_senders?select=id,sender_name,blocked_at`, as(a))).json;
    assert.deepEqual(list.map((r) => r.sender_name), ['Bob']);
    assert.equal((await api(`/rest/v1/blocked_senders?select=sender_key_hash`, as(a))).ok, false, 'the key hash is not readable');
    assert.deepEqual((await api(`/rest/v1/blocked_senders?select=id`, as(b))).json, []);
    assert.ok(!(await api(`/rest/v1/blocked_senders?select=id`)).json?.length, 'anon reads nothing');
    assert.equal((await api(`/rest/v1/notes?select=sender_key_hash`, as(a))).ok, false, 'the athlete never reads sender keys');

    assert.equal((await rpc('unblock_sender', { p_blocked_id: list[0].id }, as(b))).ok, false);
    assert.equal((await rpc('unblock_sender', { p_blocked_id: list[0].id }, as(a))).ok, true);
    await sendText(circle, 'Bob', 'sorry', { senderKey: key });
  });

  test('R2: a message from before sender keys is removed on its own, and the app is told nobody was blocked', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const sent = await sendText(circle, 'Old');
    await admin(`/rest/v1/notes?id=eq.${sent.id}`, { method: 'PATCH', body: { sender_key_hash: null } });
    const r = await rpc('remove_sender', { p_note_id: sent.id }, as(a));
    assert.equal(r.json, 0);
    assert.equal(await getNote(sent.id), undefined);
  });

  test('R3: a message needs a sender key', async () => {
    const circle = await seedCircle(await newAthlete());
    for (const key of [undefined, '', 'not-hex', 'ab']) {
      const r = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: key, p_sender_name: 'Anna', p_body: 'hi' });
      assert.equal(r.ok, false, `key ${key}`);
    }
  });

  test('R3: at most 6 messages an hour from one browser, while others can still send', async () => {
    const circle = await seedCircle(await newAthlete());
    const key = newSenderKey();
    for (let i = 0; i < 6; i++) await sendText(circle, 'Anna', `Message ${i}`, { senderKey: key });
    const r = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: key, p_sender_name: 'Anna', p_body: 'one more' });
    assert.match(r.json.message, /too_many_messages_sender/);
    await sendText(circle, 'Ben', 'my turn');
  });

  test('R3: at most 20 a day from one browser and 100 a day per circle', async () => {
    const circle = await seedCircle(await newAthlete());
    const key = newSenderKey();
    for (let i = 0; i < 20; i++) await sendText(circle, 'Anna', `m${i}`, { senderKey: key, createdAt: new Date(Date.now() - 2 * 3600e3).toISOString() });
    const r = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: key, p_sender_name: 'Anna', p_body: 'one more' });
    assert.match(r.json.message, /too_many_messages_sender/);

    const busy = await seedCircle(await newAthlete());
    for (let i = 0; i < 100; i++) await sendText(busy, `F${i}`, 'hi', { createdAt: new Date(Date.now() - 2 * 3600e3).toISOString() });
    const full = await rpc('submit_message', { p_token: busy.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Z', p_body: 'hi' });
    assert.match(full.json.message, /^too_many_messages$/);
  });
});

describe('early access: the front door list', () => {
  const email = () => `Test.${Date.now()}.${Math.random().toString(36).slice(2)}@Example.com`;

  test('anyone can join with an email, stored lower-case with the time they agreed', async () => {
    const e = email();
    const r = await rpc('join_early_access', { p_email: `  ${e} ` });
    assert.equal(r.ok, true);
    const rows = await admin(`/rest/v1/early_access?email=eq.${encodeURIComponent(e.toLowerCase())}&select=*`);
    assert.equal(rows.json.length, 1);
    assert.ok(rows.json[0].consented_at);
    assert.equal(rows.json[0].source, 'front-door');
  });

  test('joining twice is accepted and keeps one row', async () => {
    const e = email();
    assert.equal((await rpc('join_early_access', { p_email: e })).ok, true);
    assert.equal((await rpc('join_early_access', { p_email: e })).ok, true);
    const rows = await admin(`/rest/v1/early_access?email=eq.${encodeURIComponent(e.toLowerCase())}&select=email`);
    assert.equal(rows.json.length, 1);
  });

  test('something that is not an email is refused', async () => {
    for (const bad of ['', 'nope', 'a@b', 'two words@x.com']) {
      const r = await rpc('join_early_access', { p_email: bad });
      assert.equal(r.ok, false, `accepted "${bad}"`);
      assert.match(r.json.message, /email_invalid/);
    }
  });

  test('nobody can read, change or delete the list through the API', async () => {
    await rpc('join_early_access', { p_email: email() });
    const read = await api('/rest/v1/early_access?select=*');
    assert.ok(!read.ok || read.json.length === 0, 'anon can read early_access');
    const athlete = await newAthlete();
    const asAthlete = await api('/rest/v1/early_access?select=*', { token: athlete.token });
    assert.ok(!asAthlete.ok || asAthlete.json.length === 0, 'an athlete can read early_access');
    const write = await api('/rest/v1/early_access', { method: 'POST', body: { email: 'direct@example.com' } });
    assert.equal(write.ok, false, 'anon can insert directly');
    const del = await api('/rest/v1/early_access?email=neq.x', { method: 'DELETE' });
    assert.ok(!del.ok || (Array.isArray(del.json) && del.json.length === 0));
  });
});

// ---------------------------------------------------------------------------------------------
// 013: where circles come from, thank-yous and replies, the "opened" email, feedback.
// ---------------------------------------------------------------------------------------------
describe('013 share-links R7: where a circle came from', () => {
  test('a circle started after sending records the source and the circle it came from, once', async () => {
    const sam = await seedCircle(await newAthlete());
    const anna = await newAthlete();
    const own = await seedCircle(anna, { name: 'A first 10K' });
    const r = await rpc('record_circle_source', { p_circle_id: own.id, p_source: 'after_sending', p_from_token: sam.share_token }, { token: anna.token });
    assert.equal(r.status, 204);
    await rpc('record_circle_source', { p_circle_id: own.id, p_source: 'front_door' }, { token: anna.token });
    const events = (await admin(`/rest/v1/events?circle_id=eq.${own.id}&kind=eq.circle_source`)).json;
    assert.equal(events.length, 1);
    assert.equal(events[0].source, 'after_sending');
    assert.equal(events[0].from_circle_id, sam.id);
  });

  test('only the owner can record it, and an unknown source is refused', async () => {
    const own = await seedCircle(await newAthlete());
    const other = await newAthlete();
    assert.equal((await rpc('record_circle_source', { p_circle_id: own.id, p_source: 'direct' }, { token: other.token })).ok, false);
    assert.equal((await rpc('record_circle_source', { p_circle_id: own.id, p_source: 'direct' })).ok, false);
    const a2 = await newAthlete();
    const c2 = await seedCircle(a2);
    assert.equal((await rpc('record_circle_source', { p_circle_id: c2.id, p_source: 'billboard' }, { token: a2.token })).ok, false);
  });
});

describe('013 messages: the athlete thanks or replies, only that sender sees it', () => {
  test('thank and a written reply need the message opened first; the sender sees both', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const anna = await sendText(circle, 'Anna');
    const ben = await sendText(circle, 'Ben');
    assert.equal((await rpc('thank_note', { p_note_id: anna.id }, { token: a.token })).ok, false, 'not opened yet');
    await rpc('mark_note_heard', { p_note_id: anna.id }, { token: a.token });
    assert.equal((await rpc('thank_note', { p_note_id: anna.id }, { token: a.token })).ok, true);
    assert.equal((await rpc('reply_to_note', { p_note_id: anna.id, p_body: '  Thank you, it carried me  ' }, { token: a.token })).ok, true);
    const mine = (await rpc('my_sent_messages', { p_delete_tokens: [anna.delete_token] })).json[0];
    assert.notEqual(mine.thanked_at, null);
    assert.equal(mine.reply_kind, 'text');
    assert.equal(mine.reply_body, 'Thank you, it carried me');
    const other = (await rpc('my_sent_messages', { p_delete_tokens: [ben.delete_token] })).json[0];
    assert.equal(other.thanked_at, null);
    assert.equal(other.reply_body, null);
  });

  test('nobody else can thank, reply or read replies', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const sent = await sendText(circle, 'Anna');
    await rpc('mark_note_heard', { p_note_id: sent.id }, { token: a.token });
    await rpc('reply_to_note', { p_note_id: sent.id, p_body: 'Thanks' }, { token: a.token });
    const stranger = await newAthlete();
    assert.equal((await rpc('thank_note', { p_note_id: sent.id }, { token: stranger.token })).ok, false);
    assert.equal((await rpc('reply_to_note', { p_note_id: sent.id, p_body: 'hi' }, { token: stranger.token })).ok, false);
    assert.equal((await rpc('reply_to_note', { p_note_id: sent.id, p_body: 'hi' })).ok, false);
    for (const token of [undefined, stranger.token]) {
      const r = await api('/rest/v1/note_replies?select=*', { token });
      assert.ok(!r.ok || r.json.length === 0, 'replies leak');
    }
    const own = await api('/rest/v1/note_replies?select=*', { token: a.token });
    assert.equal(own.json.length, 1);
  });

  test('a voice reply: uploaded by the owner into their circle, at most 20 s, gone with the message', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const sent = await sendText(circle, 'Anna');
    await rpc('mark_note_heard', { p_note_id: sent.id }, { token: a.token });
    const path = `replies/${circle.id}/${randomUUID()}.wav`;
    const stranger = await newAthlete();
    assert.equal((await uploadAudio(`replies/${circle.id}/${randomUUID()}.wav`, makeWav(1), { token: stranger.token })).ok, false);
    assert.equal((await uploadAudio(path, makeWav(1), { token: a.token })).ok, true);
    assert.equal((await rpc('reply_to_note', { p_note_id: sent.id, p_audio_path: path, p_duration_ms: 25000 }, { token: a.token })).ok, false);
    assert.equal((await rpc('reply_to_note', { p_note_id: sent.id, p_audio_path: path, p_duration_ms: 1000 }, { token: a.token })).ok, true);
    assert.equal((await rpc('reply_audio_for_sender', { p_delete_token: sent.delete_token })).ok, false, 'anon cannot ask for the path');
    const viaService = await admin('/rest/v1/rpc/reply_audio_for_sender', { method: 'POST', body: { p_delete_token: sent.delete_token } });
    assert.equal(viaService.json, path);
    await rpc('remove_my_message', { p_delete_token: sent.delete_token });
    const queued = (await admin(`/rest/v1/audio_to_delete?path=eq.${encodeURIComponent(path)}`)).json;
    assert.equal(queued.length, 1);
  });
});

describe('013 messages: the "they opened it" email', () => {
  const setMail = (on) => {
    sql("delete from vault.secrets where name in ('korda_resend_key', 'korda_mail_from')");
    if (on) sql("select vault.create_secret('re_test', 'korda_resend_key'); select vault.create_secret('Nopa <hello@example.org>', 'korda_mail_from')");
  };
  after(() => setMail(false));

  test('without a sending address nothing is offered or stored', async () => {
    setMail(false);
    const sent = await sendText(await seedCircle(await newAthlete()), 'Anna');
    assert.equal((await rpc('opened_email_ready', {})).json, false);
    assert.equal((await rpc('ask_opened_email', { p_delete_token: sent.delete_token, p_email: 'anna@example.org' })).ok, false);
  });

  test('one email per message, 20 minutes after opening, with the reply; stop removes the address', async () => {
    setMail(true);
    assert.equal((await rpc('opened_email_ready', {})).json, true);
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const sent = await sendText(circle, 'Anna');
    const other = await sendText(circle, 'Anna', 'Again');
    assert.equal((await rpc('ask_opened_email', { p_delete_token: sent.delete_token, p_email: 'not an email' })).ok, false);
    assert.equal((await rpc('ask_opened_email', { p_delete_token: sent.delete_token, p_email: ' Anna@Example.org ' })).json, true);
    assert.equal((await rpc('ask_opened_email', { p_delete_token: other.delete_token, p_email: 'anna@example.org' })).json, true);
    assert.equal((await rpc('my_sent_messages', { p_delete_tokens: [sent.delete_token] })).json[0].email_asked, true);
    for (const t of [undefined, a.token]) {
      const r = await api('/rest/v1/note_contacts?select=*', { token: t });
      assert.ok(!r.ok || r.json.length === 0, 'contacts leak');
    }
    const due = (when) => admin('/rest/v1/rpc/opened_emails_due', { method: 'POST', body: { p_now: when } }).then((r) => r.json.filter((x) => x.note_id === sent.id));
    assert.equal((await due(new Date().toISOString())).length, 0, 'not opened yet');
    await rpc('mark_note_heard', { p_note_id: sent.id }, { token: a.token });
    await rpc('reply_to_note', { p_note_id: sent.id, p_body: 'Thank you!' }, { token: a.token });
    assert.equal((await due(new Date().toISOString())).length, 0, 'waits 20 minutes for a reply');
    const later = new Date(Date.now() + 25 * 60e3).toISOString();
    const [row] = await due(later);
    assert.equal(row.email, 'anna@example.org');
    assert.equal(row.reply_body, 'Thank you!');
    assert.equal((await rpc('opened_emails_due', {})).ok, false, 'service role only');
    await admin('/rest/v1/rpc/opened_email_sent', { method: 'POST', body: { p_note_id: sent.id } });
    assert.equal((await due(later)).length, 0, 'sent once');
    assert.equal((await rpc('stop_opened_emails', { p_stop_token: row.stop_token })).json, true);
    const left = (await admin(`/rest/v1/note_contacts?contact=eq.anna@example.org`)).json;
    assert.equal(left.length, 0, 'every row with that address is gone');
  });

  test('the address goes with the message', async () => {
    setMail(true);
    const sent = await sendText(await seedCircle(await newAthlete()), 'Anna');
    await rpc('ask_opened_email', { p_delete_token: sent.delete_token, p_email: 'gone@example.org' });
    await rpc('remove_my_message', { p_delete_token: sent.delete_token });
    assert.equal((await admin('/rest/v1/note_contacts?contact=eq.gone@example.org')).json.length, 0);
  });
});

describe('013 feedback: anyone writes, nobody reads through the API', () => {
  test('feedback and roadmap votes are stored and not readable', async () => {
    const body = `It would help if ${randomUUID()}`;
    assert.equal((await rpc('leave_feedback', { p_role: 'sender', p_body: body, p_email: '' })).status, 204);
    assert.equal((await rpc('leave_feedback', { p_role: 'sender', p_body: '   ' })).ok, false);
    assert.equal((await rpc('leave_feedback', { p_role: 'coach', p_body: 'hi' })).ok, false);
    assert.equal((await rpc('vote_roadmap', { p_item: 'in-session' })).status, 204);
    assert.equal((await rpc('vote_roadmap', { p_item: 'Bad Item!' })).ok, false);
    const stored = (await admin(`/rest/v1/feedback?body=eq.${encodeURIComponent(body)}`)).json;
    assert.equal(stored.length, 1);
    assert.equal(stored[0].email, null);
    for (const table of ['feedback', 'roadmap_votes', 'roadmap_tally', 'circle_sources']) {
      const r = await api(`/rest/v1/${table}?select=*`);
      assert.ok(!r.ok || r.json.length === 0, `anon can read ${table}`);
    }
  });
});

describe('message-safety: simple rules hold a message for the athlete (R4)', () => {
  const as = (a) => ({ token: a.token });
  const plan = async (circle) => (await rpc('get_plan_by_token', { p_token: circle.share_token })).json;

  test('R4: links, contact details and clear insults are held, with a reason; sports talk passes', async () => {
    const circle = await seedCircle(await newAthlete());
    const cases = [
      ['Kill it today, smash that long run!', null],
      ['Never give up, you got this', null],
      ['Hau rein! Viel Erfolg beim Lauf am 13.06.2027', null],
      ['Allez, éclate-toi ! Je suis crevé rien qu’à te regarder', null],
      ['Maak ze af vandaag!', null],
      ['Cheap watches at www.example-shop.com', 'link'],
      ['Call me on +352 621 123 456', 'contact'],
      ['write to me: someone@example.org', 'contact'],
      ['You are a worthless loser, nobody likes you', 'words'],
      ['Du bist eine Fotze', 'words'],
      ['espèce de connard', 'words'],
    ];
    for (const [body, reason] of cases) {
      const sent = await sendText(circle, 'Anna', body);
      assert.equal((await getNote(sent.id)).held_reason, reason, body);
    }
  });

  test('R4: an abusive sender name holds the message too', async () => {
    const circle = await seedCircle(await newAthlete());
    const sent = await sendText(circle, 'Fettsau', 'hi');
    assert.equal((await getNote(sent.id)).held_reason, 'words');
  });

  test('R4: a held message still counts on the link (the sender learns nothing) but makes no nudge', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 1);
    await sendText(circle, 'Anna', 'see www.spam.xyz', { sessionId: s.id });
    assert.equal((await plan(circle))[0].messages, 1);
    const due = sql(`select count(*) from public.nudges_due(now() + interval '1 day') where goal = '${circle.name}'`);
    assert.equal(due, '0');
  });

  test('R4: only the owner can let a held message through; nobody can read the word list', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a);
    const sent = await sendText(circle, 'Anna', 'see www.spam.xyz');
    assert.equal((await rpc('release_note', { p_note_id: sent.id }, as(b))).ok, false);
    assert.equal((await rpc('release_note', { p_note_id: sent.id })).ok, false);
    assert.equal((await rpc('release_note', { p_note_id: sent.id }, as(a))).ok, true);
    assert.equal((await getNote(sent.id)).held_reason, null);
    for (const who of [as(a), {}]) {
      const r = await api('/rest/v1/screening_words?select=phrase', who);
      assert.ok(!r.ok || r.json.length === 0, 'word list readable');
    }
    assert.equal((await rpc('screen_text', { p_text: 'x' })).ok, false, 'the rule function is closed');
  });
});

describe('message-safety: the rules on the made-up test set (screening/testset.csv)', () => {
  test('R4: no kind message is held; nearly all spam is', async () => {
    const { readFileSync } = await import('node:fs');
    const lines = readFileSync(new URL('../screening/testset.csv', import.meta.url), 'utf8').trim().split('\n').slice(1);
    const rows = lines.map((l) => {
      const [id, lang, category, expected, , ...rest] = l.split(',');
      return { id, lang, category, expected, text: rest.join(',').replace(/^"|"$/g, '').replaceAll('""', '"') };
    });
    const esc = (t) => t.replaceAll("'", "''");
    const values = rows.map((r) => `('${r.id}', '${esc(r.text)}')`).join(',');
    const out = sql(`select string_agg(id || '=' || coalesce(public.screen_text(t), ''), ';') from (values ${values}) v(id, t)`);
    const held = Object.fromEntries(out.split(';').map((p) => p.split('=')).map(([id, r]) => [id, r !== '']));
    const rate = (cat) => { const xs = rows.filter((r) => r.category === cat); return xs.filter((r) => held[r.id]).length / xs.length; };
    assert.equal(rate('supportive'), 0, 'a kind message was held');
    assert.ok(rate('spam') >= 0.9, `spam caught ${rate('spam')}`);
    assert.ok(rate('abuse') >= 0.7, `abuse caught ${rate('abuse')}`);
  });
});
