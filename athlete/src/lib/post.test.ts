import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backersLine, fitWithin } from './post.ts';

test('#42: the post names who backed the session, and only them', () => {
  assert.equal(backersLine([], 'Sam'), '');
  assert.equal(backersLine(['Anna'], 'Sam'), 'Anna was with Sam today');
  assert.equal(backersLine(['Anna', 'Ben'], 'Sam'), 'Anna and Ben were with Sam today');
  assert.equal(backersLine(['Anna', 'Ben', 'Chris'], 'Sam'), 'Anna, Ben and Chris were with Sam today');
  assert.equal(backersLine(['Anna', 'Ben', 'Chris', 'Dee'], 'Sam'), 'Anna, Ben and 2 others were with Sam today');
});

test('#42: photos are shrunk in the phone, never enlarged', () => {
  assert.deepEqual(fitWithin(4032, 3024), { width: 1280, height: 960 });
  assert.deepEqual(fitWithin(3024, 4032), { width: 960, height: 1280 });
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 });
});
