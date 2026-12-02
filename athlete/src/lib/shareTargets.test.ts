import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareMessage, shareTargets } from './shareTargets.ts';

const link = 'https://example.org/supporter/?c=abc123';

test('shareMessage: names the goal, ends with the link, says no app for them', () => {
  const m = shareMessage('Berlin Marathon', link);
  assert.match(m, /Berlin Marathon/);
  assert.match(m, /No app or account needed/);
  assert.ok(m.endsWith(link));
});

test('shareTargets: WhatsApp, Messages and email carry the whole message, encoded', () => {
  const [wa, sms, mail] = shareTargets('A first 10K & more', link);
  const text = encodeURIComponent(shareMessage('A first 10K & more', link));
  assert.equal(wa.url, `https://wa.me/?text=${text}`);
  assert.equal(sms.url, `sms:?&body=${text}`);
  assert.ok(mail.url.startsWith('mailto:?subject=Be%20in%20my%20circle%20for%20A%20first%2010K%20%26%20more&body='));
  assert.ok(!wa.url.includes(' ') && !wa.url.includes('&more'));
});
