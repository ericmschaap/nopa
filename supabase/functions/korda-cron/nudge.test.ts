import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bySubscription, nudgeText, type NudgeRow } from './nudge.ts';

const row = (over: Partial<NudgeRow> = {}): NudgeRow => ({
  subscription_id: 's1', endpoint: 'https://x', p256dh: 'k', auth: 'a', local_day: '2026-12-01',
  goal: 'Berlin Marathon', kind: 'long', waiting: 3, ...over,
});

test('nudge: says how many are waiting and for which session', () => {
  assert.deepEqual(nudgeText([row()]), { title: 'Berlin Marathon', body: "3 messages are waiting for today's long one." });
  assert.equal(nudgeText([row({ waiting: 1, kind: 'easy' })]).body, "One message is waiting for today's easy one.");
});

test('nudge: two goals with a session today make one notification', () => {
  const rows = [row(), row({ goal: 'Swim', kind: 'hard', waiting: 1 }), row({ subscription_id: 's2' })];
  const groups = bySubscription(rows);
  assert.equal(groups.length, 2);
  assert.deepEqual(nudgeText(groups[0]), { title: 'Nopa', body: "3 messages are waiting for today's long one. One message is waiting for today's hard one." });
});
