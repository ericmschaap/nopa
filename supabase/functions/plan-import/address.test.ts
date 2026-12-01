import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarAddress, readLimited } from './address.ts';

test('plan-import fetches public https calendar links only', () => {
  assert.equal(calendarAddress('webcal://www.trainingpeaks.com/ical/ABC.ics')?.toString(), 'https://www.trainingpeaks.com/ical/ABC.ics');
  assert.ok(calendarAddress('https://calendar.google.com/calendar/ical/x%40group/private-1/basic.ics'));
  for (const bad of ['http://example.com/a.ics', 'https://localhost/a.ics', 'https://127.0.0.1/a.ics', 'https://[::1]/a.ics', 'https://10.0.0.1/a.ics',
    'https://db.internal/a.ics', 'https://user:pw@example.com/a.ics', 'https://example.com:5432/a.ics', 'file:///etc/passwd', 'nonsense', 42, null]) {
    assert.equal(calendarAddress(bad), null, String(bad));
  }
});

test('plan-import reads at most the size it allows', async () => {
  assert.equal(await readLimited(new Response('BEGIN:VCALENDAR'), 100), 'BEGIN:VCALENDAR');
  assert.equal(await readLimited(new Response('x'.repeat(101)), 100), null);
});
