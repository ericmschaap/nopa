import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bySubscription, clip, pushText, pushUrl, reminderText, reminderUrl, whoIsWithYou, type PushRow } from './push.ts';

const row = (over: Partial<PushRow> = {}): PushRow => ({
  subscription_id: 's1', endpoint: 'e', p256dh: 'p', auth: 'a', local_day: '2027-01-04', names_only: false,
  circle_id: 'c1', goal: 'Berlin', kind: 'big', word: 'long run', title: null, names: [], teaser: null, came_back: null, ...over,
});

test('who is with you: names, then "and N others"', () => {
  assert.equal(whoIsWithYou(['Anna']), 'Anna');
  assert.equal(whoIsWithYou(['Anna', 'Ben']), 'Anna and Ben');
  assert.equal(whoIsWithYou(['Anna', 'Ben', 'Chris']), 'Anna, Ben and Chris');
  assert.equal(whoIsWithYou(['Anna', 'Ben', 'Chris', 'Dee']), 'Anna, Ben and 2 others');
});

test('one push carries the day: who, and a short teaser of the first words', () => {
  const t = pushText([row({ names: ['Anna', 'Ben', 'Chris', 'Dee'], teaser: 'Go well today, I am so proud of you' })]);
  assert.equal(t.title, 'Berlin');
  assert.equal(t.body, 'Anna, Ben and 2 others are with you for today\'s long run. “Go well today, I am so proud of you”');
});

test('names only: the lock screen never shows the words', () => {
  const t = pushText([row({ names: ['Anna'], teaser: 'Secret words', names_only: true })]);
  assert.equal(t.body, "Anna is with you for today's long run.");
});

test('an imported title is part of the session', () => {
  const t = pushText([row({ kind: 'hard', word: 'intervals', title: '6 x 800 m', names: ['Anna'] })]);
  assert.equal(t.body, "Anna is with you for today's intervals, 6 x 800 m.");
});

test('a quiet day never mentions the gap: a loved message comes back, or just a good wish', () => {
  assert.equal(pushText([row({ came_back: 'Mum' })]).body, "Something Mum wrote, back for today's long run.");
  const plain = pushText([row()]).body;
  assert.equal(plain, 'Have a good long run today.');
  assert.doesNotMatch(plain, /no one|nobody|no message|missed|did you train/i);
});

test('several circles today make one push with a line each', () => {
  const t = pushText([row({ names: ['Anna'] }), row({ circle_id: 'c2', goal: 'The summit', kind: 'light', word: 'easy' })]);
  assert.equal(t.title, 'Today');
  assert.equal(t.body, "Anna is with you for today's long run. Have a good easy one today.");
  assert.equal(bySubscription([row(), row({ circle_id: 'c2' }), row({ subscription_id: 's2' })]).length, 2);
});

test('teasers are cut at a word, with an ellipsis', () => {
  assert.equal(clip('short'), 'short');
  const long = clip('This is a rather long message that keeps going well past the sixty character mark');
  assert.ok(long.length <= 61 && long.endsWith('…') && !long.includes('  '));
});

test('tapping the push opens the app for that day', () => {
  assert.equal(pushUrl('https://x.github.io/nopa/app/', '2027-01-04'), 'https://x.github.io/nopa/app/?pushed=2027-01-04');
});

test('the evening reminder asks how it went, and "not today" is a fine answer', () => {
  assert.deepEqual(reminderText([row()]), {
    title: 'Berlin', body: 'How did today\'s long run go? A photo or a line is enough, and "not today" is fine too.',
  });
  assert.match(reminderText([row({ word: 'easy' })]).body, /^How did today's easy one go\?/);
  const names = reminderText([row({ names: ['Anna'], teaser: 'Secret words' })]).body;
  assert.doesNotMatch(names, /Anna|Secret|missed|forgot|did you/i);
});

test('several open sessions make one reminder', () => {
  const t = reminderText([row(), row({ circle_id: 'c2', goal: 'The summit' })]);
  assert.equal(t.title, 'Today');
  assert.match(t.body, /^How did today's sessions go\?/);
});

test('tapping the reminder opens "How did it go?" for that day, not the messages', () => {
  const app = 'https://x.github.io/nopa/app/';
  assert.equal(reminderUrl(app, [row()]), `${app}?howdiditgo=2027-01-04&goal=c1`);
  assert.equal(reminderUrl(app, [row(), row({ circle_id: 'c2' })]), `${app}?howdiditgo=2027-01-04`, 'several: the athlete picks');
});
