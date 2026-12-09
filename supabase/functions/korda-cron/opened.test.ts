import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openedEmail, type OpenedRow } from './opened.ts';

const links = { senderUrl: 'https://example.org/supporter/', appUrl: 'https://example.org/app/' };
const row = (over: Partial<OpenedRow> = {}): OpenedRow => ({
  note_id: 'n1', email: 'anna@example.org', stop_token: 'stop1', share_token: 'abc123', athlete_name: 'Sam',
  goal: 'Berlin Marathon', session_day: '2026-12-05', session_kind: 'long', opened_at: '2026-12-05T07:00:00Z',
  thanked: false, reply_kind: null, reply_body: null, ...over,
});

test('opened email: says who opened it and for which session', () => {
  const m = openedEmail(row(), links);
  assert.equal(m.subject, 'Sam opened your message');
  assert.match(m.text, /^Sam opened your message for Saturday's long one\./);
});

test('opened email: carries the heart and a written reply', () => {
  const m = openedEmail(row({ thanked: true, reply_kind: 'text', reply_body: 'Thank you <3' }), links);
  assert.match(m.text, /Sam sent you a heart\./);
  assert.match(m.text, /Sam wrote back: "Thank you <3"/);
  assert.ok(!m.html.includes('<3'), 'reply text is escaped in HTML');
});

test('opened email: a voice reply points to the link', () => {
  const m = openedEmail(row({ reply_kind: 'voice', session_day: null, session_kind: null }), links);
  assert.match(m.text, /^Sam opened your message\./);
  assert.match(m.text, /voice reply\. Hear it on the link: https:\/\/example\.org\/supporter\/\?c=abc123/);
});

test('opened email: start-a-circle carries its source, and there is a stop link', () => {
  const m = openedEmail(row(), links);
  assert.ok(m.text.includes('https://example.org/app/?from=opened_email&ref=abc123'));
  assert.ok(m.text.includes('https://example.org/supporter/?c=abc123&stop=stop1'));
  assert.ok(m.html.includes('href="https://example.org/app/?from=opened_email&amp;ref=abc123"'));
});
