import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrivalFrom, rememberArrival, takeArrival, withoutArrival, type Store } from './source.ts';

function memory(): Store {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k) };
}
const REF = '0123456789abcdef0123';

test('source: reads where they came from, ignores what it does not know', () => {
  assert.deepEqual(arrivalFrom(`https://x.org/app/?from=after_sending&ref=${REF}`), { source: 'after_sending', ref: REF });
  assert.deepEqual(arrivalFrom('https://x.org/app/?from=front_door'), { source: 'front_door', ref: null });
  assert.deepEqual(arrivalFrom('https://x.org/app/?from=opened_email&ref=<script>'), { source: 'opened_email', ref: null });
  assert.equal(arrivalFrom('https://x.org/app/?from=billboard'), null);
  assert.equal(arrivalFrom('https://x.org/app/'), null);
});

test('source: the address is tidied, other parameters kept', () => {
  assert.equal(withoutArrival(`https://x.org/app/?own=abc&from=after_sending&ref=${REF}`), 'https://x.org/app/?own=abc');
});

test('source: the first arrival counts, and is used once', () => {
  const s = memory();
  rememberArrival(s, { source: 'after_sending', ref: REF });
  rememberArrival(s, { source: 'front_door', ref: null });
  assert.deepEqual(takeArrival(s), { source: 'after_sending', ref: REF });
  assert.deepEqual(takeArrival(s), { source: 'direct', ref: null });
});
