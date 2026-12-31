// Database-level checks of the server rules, run against the local Supabase stack:
//   npm run db:test
import { test, describe, after } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { SERVICE_ROLE_KEY } from './local.mjs';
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
      assert.ok(['name', 'athlete_name', 'finish_date', 'words', 'sessions_together'].includes(key), `unexpected field ${key}`);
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

  test('text only (#41): a new voice message is refused, and the link can no longer upload audio', async () => {
    const circle = await seedCircle(await newAthlete());
    const path = newAudioPath(circle);
    assert.equal((await uploadAudio(path, makeWav())).ok, false, 'anon upload into the inbox is closed');
    await uploadAudio(path, makeWav(), { key: SERVICE_ROLE_KEY });
    const voice = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Anna', p_audio_path: path, p_duration_ms: 1000 });
    assert.match(voice.json.message, /text_only/);
    const bad = await rpc('submit_message', { p_token: 'nope', p_sender_key: newSenderKey(), p_sender_name: 'Anna', p_body: 'hi' });
    assert.match(bad.json.message, /circle_not_found/);
    assert.equal((await api(`/storage/v1/object/notes/${path}`)).ok, false, 'anon cannot read audio');
  });

  test('text only (#41): 280 characters at most, counted without the spaces around it', async () => {
    const circle = await seedCircle(await newAthlete());
    const ok = await sendText(circle, 'Ben', `  ${'x'.repeat(280)}  `);
    assert.equal((await getNote(ok.id)).body.length, 280);
    const long = await rpc('submit_message', { p_token: circle.share_token, p_sender_key: newSenderKey(), p_sender_name: 'Ben', p_body: 'x'.repeat(281) });
    assert.match(long.json.message, /message_too_long/);
    const direct = await admin('/rest/v1/notes', { method: 'POST', body: { circle_id: circle.id, sender_name: 'Ben', kind: 'text', body: 'y'.repeat(281) } });
    assert.equal(direct.ok, false, 'the table refuses it too');
  });

  test('text only (#41): an older voice message still plays for the athlete and can be opened', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const sent = await sendVoice(circle, 'Anna');
    const note = await getNote(sent.id);
    assert.equal(note.kind, 'voice');
    const url = await api(`/storage/v1/object/sign/notes/${note.audio_path}`, { method: 'POST', body: { expiresIn: 60 }, token: a.token });
    assert.equal(url.ok, true, 'the athlete can still get a link to the audio');
    assert.equal((await rpc('mark_note_heard', { p_note_id: sent.id }, { token: a.token })).ok, true);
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
    await rpc('mark_note_heard', { p_note_id: sent.id }, { token: a.token });
    await rpc('remove_my_message', { p_delete_token: sent.delete_token });
    const events = (await admin(`/rest/v1/events?circle_id=eq.${circle.id}&order=id`)).json;
    assert.deepEqual(events.map((e) => e.kind), ['circle_created', 'link_opened', 'message_sent_text', 'message_opened', 'message_removed']);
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
    await uploadAudio(path, makeWav(), { key: SERVICE_ROLE_KEY });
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

describe('trail and session words (#43)', () => {
  test('the sport sets the words, the same in the database as in the app; the athlete renames them', async () => {
    const { DEFAULT_WORDS } = await import('../athlete/src/lib/words.ts');
    for (const [sport, words] of Object.entries(DEFAULT_WORDS)) {
      assert.deepEqual(JSON.parse(sql(`select public.default_session_words('${sport}')::text`)), words, sport);
    }
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const link = async () => (await rpc('get_circle_by_token', { p_token: circle.share_token })).json[0];
    assert.deepEqual((await link()).words, DEFAULT_WORDS.other);
    const set = await rpc('set_circle_words', { p_circle_id: circle.id, p_sport: 'lift', p_words: { light: 'technique', hard: 'heavy day', big: 'PR day' }, p_show_titles: false }, { token: a.token });
    assert.equal(set.ok, true);
    assert.deepEqual((await link()).words, { light: 'technique', hard: 'heavy day', big: 'PR day' });
    assert.deepEqual((await admin(`/rest/v1/circles?id=eq.${circle.id}&select=session_words`)).json[0].session_words, { big: 'PR day' }, 'only the renamed word is kept');
    assert.equal((await rpc('set_circle_words', { p_circle_id: circle.id, p_sport: 'lift', p_words: {}, p_show_titles: true }, { token: (await newAthlete()).token })).ok, false, 'only the owner');
    assert.equal((await rpc('set_circle_words', { p_circle_id: circle.id, p_sport: 'golf', p_words: {}, p_show_titles: true }, { token: a.token })).ok, false, 'known sports only');
    assert.equal((await rpc('set_circle_words', { p_circle_id: circle.id, p_sport: 'run', p_words: { light: 'x'.repeat(31) }, p_show_titles: true }, { token: a.token })).ok, false, 'short words');
  });

  test('the link shows imported titles unless the athlete hides them; sessions together counts done sessions', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 1, 'hard', 45);
    await admin(`/rest/v1/sessions?id=eq.${s.id}`, { method: 'PATCH', body: { title: '6 x 800 m' } });
    const plan = async () => (await rpc('get_plan_by_token', { p_token: circle.share_token })).json;
    assert.equal((await plan())[0].title, '6 x 800 m');
    await rpc('set_circle_words', { p_circle_id: circle.id, p_sport: 'run', p_words: {}, p_show_titles: false }, { token: a.token });
    assert.equal((await plan())[0].title, null);
    const past = await seedSession(circle, -1);
    await admin(`/rest/v1/sessions?id=eq.${past.id}`, { method: 'PATCH', body: { done_at: new Date().toISOString() } });
    assert.equal((await rpc('get_circle_by_token', { p_token: circle.share_token })).json[0].sessions_together, 1);
  });

  test('the streak is gone', async () => {
    const a = await newAthlete();
    assert.equal((await rpc('my_circle_streaks', {}, { token: a.token })).status, 404);
  });
});

describe('how did it go (#42)', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
  const upload = (path, token, type = 'image/jpeg') =>
    api(`/storage/v1/object/photos/${path}`, { method: 'POST', token, body: jpeg, headers: { 'content-type': type } });
  const download = (path, token) => api(`/storage/v1/object/authenticated/photos/${path}`, { token });
  const posts = (token, circle) => api(`/rest/v1/posts?circle_id=eq.${circle.id}&select=*`, { token });

  test('the athlete posts a photo and a line; the session is done; only they read it', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 0, 'hard', 45);
    const path = `${circle.id}/${randomUUID()}.jpg`;
    assert.equal((await upload(path, a.token)).ok, true);
    const r = await rpc('post_session', { p_session_id: s.id, p_photo_path: path, p_line: ' Legs gone, head good. ' }, { token: a.token });
    assert.equal(r.ok, true, JSON.stringify(r.json));
    const [post] = (await posts(a.token, circle)).json;
    assert.equal(post.line, 'Legs gone, head good.');
    assert.equal(post.photo_path, path);
    assert.ok((await admin(`/rest/v1/sessions?id=eq.${s.id}&select=done_at`)).json[0].done_at, 'the step is lit');
    assert.equal((await download(path, a.token)).ok, true);

    const b = await newAthlete();
    assert.deepEqual((await posts(b.token, circle)).json, [], 'another athlete reads nothing');
    assert.equal((await download(path, b.token)).ok, false, 'nor the photo');
    assert.equal((await api(`/rest/v1/posts?circle_id=eq.${circle.id}`)).json.length ?? 0, 0, 'anon reads nothing');
    assert.equal((await rpc('post_session', { p_session_id: s.id, p_line: 'mine now' }, { token: b.token })).ok, false, 'nobody else posts');
    assert.equal((await api('/rest/v1/posts', { method: 'POST', token: a.token, body: { circle_id: circle.id, session_id: s.id, line: 'x' } })).ok, false, 'only through post_session');
  });

  test('a line alone is fine; nothing at all, a stranger\'s photo or a long line is refused', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 0);
    assert.equal((await rpc('post_session', { p_session_id: s.id }, { token: a.token })).json.message, 'photo_or_line');
    assert.equal((await rpc('post_session', { p_session_id: s.id, p_line: '   ' }, { token: a.token })).json.message, 'photo_or_line');
    assert.equal((await rpc('post_session', { p_session_id: s.id, p_line: 'x'.repeat(281) }, { token: a.token })).ok, false);
    const other = await seedCircle(await newAthlete());
    const theirs = `${other.id}/${randomUUID()}.jpg`;
    assert.equal((await upload(theirs, a.token)).ok, false, 'no uploads into someone else\'s circle');
    assert.equal((await upload(`${circle.id}/${randomUUID()}.png`, a.token, 'image/png')).ok, false, 'jpeg or webp only');
    assert.equal((await rpc('post_session', { p_session_id: s.id, p_photo_path: `${circle.id}/${randomUUID()}.jpg` }, { token: a.token })).json.message, 'photo_not_found');
    assert.equal((await rpc('post_session', { p_session_id: s.id, p_line: 'Pool, no photos allowed.' }, { token: a.token })).ok, true);
  });

  test('the post names who backed the session, each once, and never who was not there', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 0, 'big', 90);
    await sendText(circle, 'Anna', 'Go!', { sessionId: s.id });
    await sendText(circle, 'Ben', 'You have this.', { sessionId: s.id });
    await sendText(circle, 'Anna', 'And again!', { sessionId: s.id });
    const hiddenOne = await sendText(circle, 'Cleo', 'Hidden', { sessionId: s.id });
    await admin(`/rest/v1/notes?id=eq.${hiddenOne.id}`, { method: 'PATCH', body: { hidden_at: new Date().toISOString() } });
    const anyDay = await sendText(circle, 'Dan', 'Any day');
    await admin(`/rest/v1/notes?id=eq.${anyDay.id}`, { method: 'PATCH', body: { due_on: day(0) } });
    await sendText(circle, 'Eve', 'Another day', { sessionId: (await seedSession(circle, 2)).id });
    const r = await rpc('post_session', { p_session_id: s.id, p_line: 'Done and dusted.' }, { token: a.token });
    assert.deepEqual(r.json, ['Anna', 'Ben', 'Dan']);
    assert.deepEqual((await rpc('my_session_backers', { p_session_id: s.id }, { token: a.token })).json, ['Anna', 'Ben', 'Dan']);
    assert.equal((await rpc('my_session_backers', { p_session_id: s.id }, { token: (await newAthlete()).token })).ok, false);
    assert.equal((await rpc('session_backers', { p_session_id: s.id }, { token: a.token })).ok, false, 'the inner function is closed');
  });

  test('"Not today" is one tap, owner only, and a post afterwards clears it', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 0);
    assert.equal((await rpc('not_today', { p_session_id: s.id }, { token: (await newAthlete()).token })).ok, false);
    assert.equal((await rpc('not_today', { p_session_id: s.id }, { token: a.token })).ok, true);
    const read = async () => (await api(`/rest/v1/sessions?id=eq.${s.id}&select=not_today_at,done_at`, { token: a.token })).json[0];
    assert.ok((await read()).not_today_at);
    await rpc('post_session', { p_session_id: s.id, p_line: 'Went later after all.' }, { token: a.token });
    const after = await read();
    assert.equal(after.not_today_at, null);
    assert.ok(after.done_at);
    assert.equal((await rpc('not_today', { p_session_id: s.id }, { token: a.token })).ok, false, 'a done session is not "not today"');
  });

  test('taking a post down darkens the step and queues its photo; so does deleting the circle', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const [s1, s2] = [await seedSession(circle, 0), await seedSession(circle, -1)];
    const [p1, p2] = [`${circle.id}/${randomUUID()}.jpg`, `${circle.id}/${randomUUID()}.jpg`];
    await upload(p1, a.token);
    await upload(p2, a.token);
    await rpc('post_session', { p_session_id: s1.id, p_photo_path: p1 }, { token: a.token });
    await rpc('post_session', { p_session_id: s2.id, p_photo_path: p2, p_line: 'Late, but here.' }, { token: a.token });
    const purge = async () => (await admin('/rest/v1/rpc/photos_to_purge', { method: 'POST', body: {} })).json.map((r) => r.path);
    assert.ok(!(await purge()).includes(p1));
    assert.equal((await rpc('remove_post', { p_session_id: s1.id }, { token: (await newAthlete()).token })).ok, false);
    assert.equal((await rpc('remove_post', { p_session_id: s1.id }, { token: a.token })).ok, true);
    assert.equal((await admin(`/rest/v1/sessions?id=eq.${s1.id}&select=done_at`)).json[0].done_at, null);
    assert.ok((await purge()).includes(p1));
    assert.equal((await rpc('delete_circle', { p_circle_id: circle.id }, { token: a.token })).ok, true);
    assert.ok((await purge()).includes(p2));
    assert.equal((await api('/rest/v1/rpc/photos_to_purge', { method: 'POST', token: a.token, body: {} })).ok, false, 'server only');
    await admin('/rest/v1/rpc/photos_purged', { method: 'POST', body: { p_paths: [p1, p2] } });
    assert.ok(!(await purge()).includes(p1));
  });
});

describe('training-day push (#40)', () => {
  const sub = (n, tz = 'UTC') => ({ p_endpoint: `https://push.example.com/${n}-${crypto.randomUUID()}`, p_p256dh: 'BKey', p_auth: 'auth', p_time_zone: tz });
  const utcToday = () => new Date().toISOString().slice(0, 10);
  const at = (hhmm) => `${utcToday()}T${hhmm}:00Z`;
  const due = async (hhmm, endpoint) =>
    (await admin('/rest/v1/rpc/pushes_due', { method: 'POST', body: { p_now: at(hhmm) } })).json.filter((r) => r.endpoint === endpoint);
  const sentToday = (row) => admin('/rest/v1/rpc/nudge_sent', { method: 'POST', body: { p_subscription_id: row.subscription_id, p_local_day: row.local_day } });
  const todaySession = async (circle, extra = {}) =>
    (await admin('/rest/v1/sessions', { method: 'POST', body: { circle_id: circle.id, day: utcToday(), kind: 'big', minutes: 75, ...extra }, headers: { prefer: 'return=representation' } })).json[0];
  async function athleteWithPush(n) {
    const a = await newAthlete();
    const circle = await seedCircle(a, { finish_date: '2030-01-01' });
    const s = sub(n);
    await rpc('save_push_subscription', s, { token: a.token });
    return { a, circle, endpoint: s.p_endpoint };
  }

  test('an athlete turns the push on; only they see it; anon and athletes cannot list what is due', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const s = sub('a');
    assert.equal((await rpc('save_push_subscription', s, { token: a.token })).ok, true);
    assert.equal((await rpc('save_push_subscription', { ...sub('x'), p_time_zone: 'Mars/Olympus' }, { token: a.token })).ok, false);
    assert.equal((await rpc('save_push_subscription', sub('y'))).ok, false);
    assert.equal((await api('/rest/v1/push_subscriptions?select=endpoint', { token: a.token })).json[0].endpoint, s.p_endpoint);
    assert.deepEqual((await api('/rest/v1/push_subscriptions?select=endpoint', { token: b.token })).json, []);
    assert.equal((await api('/rest/v1/push_subscriptions?select=p256dh', { token: a.token })).ok, false, 'keys stay server-side');
    assert.equal((await rpc('pushes_due', {}, { token: a.token })).ok, false);
    assert.equal((await rpc('prepare_day_internal', { p_circle_id: crypto.randomUUID(), p_day: utcToday() }, { token: a.token })).ok, false);
  });

  test('every training day, at the athlete\'s hour, even with no messages; once a day; never on a rest day', async () => {
    const { a, circle, endpoint } = await athleteWithPush('b');
    assert.deepEqual(await due('07:30', endpoint), [], 'rest day: nothing');
    await todaySession(circle);
    assert.deepEqual(await due('06:59', endpoint), [], 'before the hour');
    const [row] = await due('07:00', endpoint);
    assert.deepEqual([row.goal, row.kind, row.names, row.local_day], ['My first 10K', 'big', [], utcToday()], 'a training day with nothing yet still has its push');
    assert.deepEqual(await due('21:00', endpoint), [], 'never in the evening');
    await sentToday(row);
    assert.deepEqual(await due('09:00', endpoint), [], 'never a second push in a day');
    assert.equal((await rpc('set_push_prefs', { p_endpoint: endpoint, p_hour: 9, p_names_only: true }, { token: a.token })).ok, true);
    assert.equal((await rpc('set_push_prefs', { p_endpoint: endpoint, p_hour: 24, p_names_only: true }, { token: a.token })).ok, false);
    assert.equal((await rpc('set_push_prefs', { p_endpoint: endpoint, p_hour: 9, p_names_only: true }, { token: (await newAthlete()).token })).ok, false, 'only the owner');
  });

  test('the athlete picks the hour; with a start time the push comes 30 minutes before it', async () => {
    const { a, circle, endpoint } = await athleteWithPush('c');
    await rpc('set_push_prefs', { p_endpoint: endpoint, p_hour: 9, p_names_only: false }, { token: a.token });
    await todaySession(circle);
    assert.deepEqual(await due('08:59', endpoint), []);
    assert.equal((await due('09:00', endpoint)).length, 1);
    const { circle: c2, endpoint: e2 } = await athleteWithPush('d');
    await todaySession(c2, { starts_at: '18:00', title: '6 x 800 m' });
    assert.deepEqual(await due('09:00', e2), [], 'not at the hour when the session has a time');
    assert.deepEqual(await due('17:29', e2), []);
    const [row] = await due('17:30', e2);
    assert.equal(row.title, '6 x 800 m');
  });

  test('one push carries the whole day: everyone with the athlete, the first words, names only when asked', async () => {
    const { a, circle, endpoint } = await athleteWithPush('e');
    const today = await todaySession(circle);
    await sendText(circle, 'Anna', 'Go well, you have trained for this', { sessionId: today.id });
    await sendText(circle, 'Ben', 'Proud of you', { sessionId: today.id });
    await sendText(circle, 'Anna', 'Another one from Anna', { sessionId: today.id });
    const later = await seedSession(circle, 3);
    await sendText(circle, 'Chris', 'For later', { sessionId: later.id });
    const [row] = await due('07:00', endpoint);
    assert.deepEqual(row.names, ['Anna', 'Ben'], 'each person once, first to write first; later days stay closed');
    assert.equal(row.teaser, 'Go well, you have trained for this');
    assert.equal(row.names_only, false);
    await rpc('set_push_prefs', { p_endpoint: endpoint, p_hour: 7, p_names_only: true }, { token: a.token });
    assert.equal((await due('07:00', endpoint))[0].names_only, true);
  });

  test('"any training day" messages are given out one or two a day, one per person, in turn', async () => {
    const { a, circle, endpoint } = await athleteWithPush('f');
    await todaySession(circle);
    for (const [who, words] of [['Anna', 'a1'], ['Anna', 'a2'], ['Anna', 'a3'], ['Ben', 'b1']]) await sendText(circle, who, words, { senderKey: who === 'Anna' ? 'a'.repeat(32) : 'b'.repeat(32) });
    const [row] = await due('07:00', endpoint);
    assert.deepEqual(row.names.sort(), ['Anna', 'Ben'], 'two today, from two people');
    const given = (await admin(`/rest/v1/notes?circle_id=eq.${circle.id}&due_on=not.is.null&select=body`)).json.map((n) => n.body).sort();
    assert.deepEqual(given, ['a1', 'b1']);
    assert.equal((await rpc('prepare_day', { p_circle_id: circle.id, p_day: utcToday() }, { token: a.token })).ok, true);
    assert.equal((await admin(`/rest/v1/notes?circle_id=eq.${circle.id}&due_on=not.is.null&select=id`)).json.length, 2, 'the same day again gives out nothing more');
    assert.equal((await rpc('prepare_day', { p_circle_id: circle.id, p_day: utcToday() }, { token: (await newAthlete()).token })).ok, false, 'only the owner');
    // The next training day: Ben has had his turn, so Anna's next one, and nothing more from Ben.
    sql(`update public.notes set heard_at = now() where circle_id = '${circle.id}' and due_on is not null`);
    const next = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    await admin('/rest/v1/sessions', { method: 'POST', body: { circle_id: circle.id, day: next, kind: 'light', minutes: 30 } });
    sql(`select public.prepare_day_internal('${circle.id}', '${next}')`);
    const second = (await admin(`/rest/v1/notes?circle_id=eq.${circle.id}&due_on=eq.${next}&select=body`)).json.map((n) => n.body);
    assert.deepEqual(second, ['a2'], 'one left in the pool after this means one today');
  });

  test('a quiet training day brings back a message the athlete loved; nothing says the day was empty', async () => {
    const { a, circle, endpoint } = await athleteWithPush('g');
    const old = await sendText(circle, 'Mum', 'You can do hard things', { createdAt: '2026-11-01T08:00:00Z' });
    sql(`update public.notes set heard_at = '2026-11-02', due_on = '2026-11-02', thanked_at = '2026-11-02' where id = '${old.id}'`);
    await todaySession(circle);
    const [row] = await due('07:00', endpoint);
    assert.deepEqual([row.names, row.came_back], [[], 'Mum']);
    assert.equal((await getNote(old.id)).resurfaced_on, utcToday());
  });

  test('hidden and held messages are never in the push', async () => {
    const { a, circle, endpoint } = await athleteWithPush('h');
    const today = await todaySession(circle);
    const hidden = await sendText(circle, 'Anna', 'Hi', { sessionId: today.id });
    await rpc('hide_note', { p_note_id: hidden.id }, { token: a.token });
    await sendText(circle, 'Rob', 'see www.spam.xyz', { sessionId: today.id });
    const [row] = await due('07:00', endpoint);
    assert.deepEqual([row.names, row.teaser], [[], null]);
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
});

describe('evening reminder (#55)', () => {
  const utcToday = () => new Date().toISOString().slice(0, 10);
  const due = async (hhmm, endpoint) =>
    (await admin('/rest/v1/rpc/reminders_due', { method: 'POST', body: { p_now: `${utcToday()}T${hhmm}:00Z` } })).json.filter((r) => r.endpoint === endpoint);
  const session = async (circle, extra = {}) =>
    (await admin('/rest/v1/sessions', { method: 'POST', body: { circle_id: circle.id, day: utcToday(), kind: 'big', minutes: 75, ...extra }, headers: { prefer: 'return=representation' } })).json[0];
  /** An athlete whose training-day message went out at `pushed` (null: not yet). */
  async function athlete(pushed = '07:00', tz = 'UTC') {
    const a = await newAthlete();
    const circle = await seedCircle(a, { finish_date: '2030-01-01' });
    const endpoint = `https://push.example.com/r-${crypto.randomUUID()}`;
    await rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: 'BKey', p_auth: 'auth', p_time_zone: tz }, { token: a.token });
    if (pushed) sql(`update public.push_subscriptions set last_nudged_on = '${utcToday()}', last_nudged_at = '${utcToday()}T${pushed}:00Z' where endpoint = '${endpoint}'`);
    return { a, circle, endpoint };
  }

  test('at 19:00 while the session is open; once a day; never from 22:00; never on a rest day', async () => {
    const { circle, endpoint } = await athlete();
    assert.deepEqual(await due('19:00', endpoint), [], 'rest day: nothing');
    await session(circle);
    assert.deepEqual(await due('18:59', endpoint), []);
    const [row] = await due('19:00', endpoint);
    assert.deepEqual([row.goal, row.circle_id, row.local_day], ['My first 10K', circle.id, utcToday()]);
    assert.ok(row.word);
    assert.equal((await due('21:59', endpoint)).length, 1);
    assert.deepEqual(await due('22:00', endpoint), []);
    await admin('/rest/v1/rpc/reminder_sent', { method: 'POST', body: { p_subscription_id: row.subscription_id, p_local_day: row.local_day } });
    assert.deepEqual(await due('20:00', endpoint), [], 'never a second reminder');
  });

  test('a post or "not today" means no reminder; taking either back means there is one again', async () => {
    const { a, circle, endpoint } = await athlete();
    const s = await session(circle);
    await rpc('not_today', { p_session_id: s.id }, { token: a.token });
    assert.deepEqual(await due('19:00', endpoint), []);
    await rpc('not_today', { p_session_id: s.id, p_not_today: false }, { token: a.token });
    assert.equal((await due('19:00', endpoint)).length, 1);
    await rpc('post_session', { p_session_id: s.id, p_line: 'Went well' }, { token: a.token });
    assert.deepEqual(await due('19:00', endpoint), []);
  });

  test('a late session is over first: 30 minutes after start plus length, or not at all when that is too late', async () => {
    const { circle, endpoint } = await athlete('17:30');
    await session(circle, { starts_at: '18:00' });   // 75 minutes, so 19:45
    assert.deepEqual(await due('19:44', endpoint), []);
    assert.equal((await due('19:45', endpoint)).length, 1);
    const early = await athlete('05:30');
    await session(early.circle, { starts_at: '06:00' });
    assert.equal((await due('19:00', early.endpoint)).length, 1, 'a morning session still waits for the evening');
    const late = await athlete('17:00');
    await session(late.circle, { starts_at: '23:00', minutes: 120 });   // over after midnight
    for (const t of ['19:00', '21:45', '01:30']) assert.deepEqual(await due(t, late.endpoint), []);
  });

  test('follows the day\'s message by two hours, and never comes without it', async () => {
    const { circle, endpoint } = await athlete('18:00');
    await session(circle);
    assert.deepEqual(await due('19:59', endpoint), []);
    assert.equal((await due('20:00', endpoint)).length, 1);
    const none = await athlete(null);
    await session(none.circle);
    assert.deepEqual(await due('21:00', none.endpoint), []);
    // The real nudge_sent records the moment.
    const id = sql(`select id from public.push_subscriptions where endpoint = '${none.endpoint}'`).trim();
    await admin('/rest/v1/rpc/nudge_sent', { method: 'POST', body: { p_subscription_id: id, p_local_day: utcToday() } });
    assert.equal(sql(`select last_nudged_at > now() - interval '1 minute' from public.push_subscriptions where id = '${id}'`).trim(), 't');
  });

  test('several goals today: one reminder, when the last session is over, for those still open', async () => {
    const { a, circle, endpoint } = await athlete();
    const second = await seedCircle(a, { name: 'The summit', finish_date: '2030-01-01' });
    const s1 = await session(circle);
    await session(second, { starts_at: '18:30', minutes: 60 });   // 20:00
    assert.deepEqual(await due('19:00', endpoint), []);
    assert.equal((await due('20:00', endpoint)).length, 2);
    await rpc('post_session', { p_session_id: s1.id, p_line: 'Done' }, { token: a.token });
    assert.deepEqual((await due('20:00', endpoint)).map((r) => r.goal), ['The summit']);
  });

  test('the athlete\'s own evening counts, not the server\'s', async () => {
    const { circle, endpoint } = await athlete('05:00', 'Asia/Dubai');   // UTC+4, no summer time
    await session(circle);
    assert.deepEqual(await due('14:59', endpoint), []);
    assert.equal((await due('15:00', endpoint)).length, 1);
  });

  test('server only: athletes and anon cannot list or mark reminders', async () => {
    const { a } = await athlete();
    for (const opts of [{ token: a.token }, {}]) {
      assert.equal((await rpc('reminders_due', {}, opts)).ok, false);
      assert.equal((await rpc('reminder_sent', { p_subscription_id: crypto.randomUUID(), p_local_day: utcToday() }, opts)).ok, false);
    }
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

describe('plan: sessions and messages left for a day', () => {
  const as = (a) => ({ token: a.token });
  const WEEK = [null, { kind: 'hard', minutes: 45 }, null, { kind: 'light', minutes: 30 }, null, null, { kind: 'big', minutes: 75 }];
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
    await rpc('set_usual_week', { p_circle_id: circle.id, p_week: WEEK.map(() => ({ kind: 'light', minutes: 20 })), p_from: day(0) }, as(a));
    const sessions = await mine(a, circle);
    assert.equal(sessions.length, 10);
    assert.equal(sessions.at(-1).day, day(9));
  });

  test('R2: one day can be added, changed and taken off', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const id = (await rpc('set_session', { p_circle_id: circle.id, p_day: day(2), p_kind: 'hard', p_minutes: 45 }, as(a))).json;
    const same = (await rpc('set_session', { p_circle_id: circle.id, p_day: day(2), p_kind: 'big', p_minutes: 90 }, as(a))).json;
    assert.equal(same, id);
    assert.deepEqual((await mine(a, circle)).map((s) => [s.day, s.kind, s.minutes]), [[day(2), 'big', 90]]);
    assert.equal((await rpc('set_session', { p_circle_id: circle.id, p_day: day(3), p_kind: 'sprint', p_minutes: 45 }, as(a))).ok, false);
    await rpc('remove_session', { p_session_id: id }, as(a));
    assert.deepEqual(await mine(a, circle), []);
  });

  test('R3: only the owner can change or read a plan directly', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 1);
    assert.equal((await rpc('set_session', { p_circle_id: circle.id, p_day: day(2), p_kind: 'light', p_minutes: 30 }, as(b))).ok, false);
    assert.equal((await rpc('set_usual_week', { p_circle_id: circle.id, p_week: WEEK, p_from: day(0) }, as(b))).ok, false);
    assert.equal((await rpc('set_session', { p_circle_id: circle.id, p_day: day(2), p_kind: 'light', p_minutes: 30 })).ok, false);
    await rpc('remove_session', { p_session_id: s.id }, as(b));
    assert.equal((await mine(a, circle)).length, 1);
    assert.deepEqual(await mine(b, circle), []);
    const direct = await api('/rest/v1/sessions', { ...as(a), method: 'POST', body: { circle_id: circle.id, day: day(5), kind: 'light', minutes: 30 } });
    assert.equal(direct.ok, false);
    const anon = await api('/rest/v1/sessions?select=*');
    assert.ok(!anon.ok || anon.json.length === 0);
  });

  test('R4: the link shows upcoming sessions with how many messages each has, never from whom', async () => {
    const circle = await seedCircle(await newAthlete());
    await seedSession(circle, -5, 'light', 30);
    const hard = await seedSession(circle, 1, 'hard', 45);
    const long = await seedSession(circle, 4, 'big', 75);
    await seedSession(circle, 70, 'light', 30);
    await seedSession(circle, 400, 'light', 30); // after the finish day
    await sendNote(circle, 'Anna', { sessionId: long.id });
    await sendNote(circle, 'Mum', { sessionId: long.id });
    await sendNote(circle, 'Ben');
    const rows = await plan(circle);
    assert.deepEqual(rows.map((r) => [r.day, r.kind, r.minutes, r.messages]), [[day(1), 'hard', 45, 0], [day(4), 'big', 75, 2], [day(70), 'light', 30, 0]]);
    assert.deepEqual(Object.keys(rows[0]).sort(), ['day', 'id', 'kind', 'messages', 'minutes', 'title']);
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
    await rpc('set_usual_week', { p_circle_id: circle.id, p_week: WEEK.map(() => ({ kind: 'light', minutes: 30 })), p_from: day(0) }, as(a));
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
    const past = await seedSession(circle, -3, 'light', 30);
    const stays = await seedSession(circle, 2, 'light', 30);
    const goes = await seedSession(circle, 3, 'hard', 45);
    const kept = await sendNote(circle, 'Anna', { sessionId: stays.id });
    const moved = await sendNote(circle, 'Ben', { sessionId: goes.id });
    const r = await rpc('import_plan', {
      p_circle_id: circle.id, p_from: day(0),
      p_sessions: [
        { day: day(2), kind: 'big', minutes: 110 },
        { day: day(5), kind: 'hard', minutes: 45 },
        { day: day(5), kind: 'light', minutes: 30 },
        { day: day(40), kind: 'light', minutes: 30 }, // after the finish day
      ],
    }, as(a));
    assert.equal(r.ok, true, JSON.stringify(r.json));
    assert.equal(r.json, 2);
    const sessions = await mine(a, circle);
    assert.deepEqual(sessions.map((s) => [s.day, s.kind, s.minutes]), [[day(-3), 'light', 30], [day(2), 'big', 110], [day(5), 'light', 30]]);
    assert.equal(sessions[0].id, past.id);
    assert.equal(sessions[1].id, stays.id);
    assert.equal((await getNote(kept)).session_id, stays.id);
    assert.equal((await getNote(moved)).session_id, null);
  });

  test('R6: bringing in nothing in range changes nothing, and only the owner can bring in a plan', async () => {
    const [a, b] = [await newAthlete(), await newAthlete()];
    const circle = await seedCircle(a, { finish_date: day(30) });
    await seedSession(circle, 2, 'light', 30);
    const empty = await rpc('import_plan', { p_circle_id: circle.id, p_from: day(0), p_sessions: [{ day: day(60), kind: 'light', minutes: 30 }] }, as(a));
    assert.equal(empty.ok, false);
    assert.match(empty.json.message, /nothing_to_import/);
    const bad = await rpc('import_plan', { p_circle_id: circle.id, p_from: day(0), p_sessions: [{ day: day(3), kind: 'sprint', minutes: 30 }] }, as(a));
    assert.equal(bad.ok, false);
    const other = await rpc('import_plan', { p_circle_id: circle.id, p_from: day(0), p_sessions: [{ day: day(3), kind: 'light', minutes: 30 }] }, as(b));
    assert.equal(other.ok, false);
    const anon = await rpc('import_plan', { p_circle_id: circle.id, p_from: day(0), p_sessions: [{ day: day(3), kind: 'light', minutes: 30 }] });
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

  test('R1: the athlete hides a message and brings it back; it stops counting on the link while hidden (and in the push, see #40)', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 1);
    const sent = await sendText(circle, 'Anna', 'Hi', { sessionId: s.id });
    assert.equal((await plan(circle))[0].messages, 1);
    assert.equal((await rpc('hide_note', { p_note_id: sent.id }, as(a))).ok, true);
    const [note] = await readNotes(a, circle);
    assert.notEqual(note.hidden_at, null, 'the athlete sees it is hidden');
    assert.equal((await plan(circle))[0].messages, 0);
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
    if (on) sql("select vault.create_secret('re_test', 'korda_resend_key'); select vault.create_secret('Korda <hello@example.org>', 'korda_mail_from')");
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

  test('R4: a held message still counts on the link (the sender learns nothing); never in the push (see #40)', async () => {
    const a = await newAthlete();
    const circle = await seedCircle(a);
    const s = await seedSession(circle, 1);
    await sendText(circle, 'Anna', 'see www.spam.xyz', { sessionId: s.id });
    assert.equal((await plan(circle))[0].messages, 1);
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
