import { test } from 'node:test';
import assert from 'node:assert/strict';
import { circleLine, circlePeople, colourIndex, initials } from './avatar.ts';

test('initials: one name gives one letter, two names give two', () => {
  assert.equal(initials('Sam'), 'S');
  assert.equal(initials(' anna  lee '), 'AL');
  assert.equal(initials('Jean Paul Sartre'), 'JS');
  assert.equal(initials('élise'), 'É');
  assert.equal(initials('🏃 Mo'), '🏃M');
  assert.equal(initials('   '), '·');
});

test('colourIndex: the same name always gets the same colour, whatever the case or spacing', () => {
  assert.equal(colourIndex('Mum', 6), colourIndex(' mum ', 6));
  for (const n of ['Sam', 'Anna', 'Dad', 'Coach Lee']) {
    const i = colourIndex(n, 6);
    assert.ok(i >= 0 && i < 6);
  }
  assert.equal(colourIndex('Sam', 0), 0);
});

test('circlePeople: athlete first, then opened senders once each, unopened ones stay hidden', () => {
  const at = '2026-12-01T07:00:00Z';
  assert.deepEqual(circlePeople('Sam', [
    { sender_name: 'Mum', heard_at: at },
    { sender_name: 'Dad', heard_at: null },
    { sender_name: 'mum ', heard_at: at },
    { sender_name: 'Anna', heard_at: at },
    { sender_name: 'sam', heard_at: at },
  ]), ['Sam', 'Mum', 'Anna']);
  assert.deepEqual(circlePeople('Sam', []), ['Sam']);
});

test('circleLine: names the people plainly', () => {
  assert.match(circleLine(['Sam']), /^Just you so far/);
  assert.equal(circleLine(['Sam', 'Mum']), 'You and Mum');
  assert.equal(circleLine(['Sam', 'Mum', 'Dad', 'Anna']), 'You, Mum, Dad and Anna');
  assert.equal(circleLine(['Sam', 'Mum', 'Dad', 'Anna', 'Tom']), 'You, Mum, Dad and 2 others');
});
