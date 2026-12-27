import { test } from 'node:test';
import assert from 'node:assert/strict';
import { togetherLine, trailLine, trailShare, trailSteps } from './trail.ts';
import { DEFAULT_WORDS, sessionName, withArticle, wordsFor } from './words.ts';
import type { PlanSession } from './plan.ts';

const s = (day: string, done = false): PlanSession => ({ id: day, day, kind: 'light', minutes: 30, done_at: done ? `${day}T18:00:00Z` : null });

test('#43: one step per session, in order; done lights up, the rest is past, today or ahead', () => {
  const steps = trailSteps([s('2027-01-05'), s('2027-01-01', true), s('2027-01-03'), s('2027-01-04')], '2027-01-04');
  assert.deepEqual(steps.map((x) => x.state), ['done', 'past', 'today', 'ahead']);
});

test('#43: first half counts steps walked, second half steps left', () => {
  const ten = Array.from({ length: 10 }, (_, i) => s(`2027-01-${String(i + 1).padStart(2, '0')}`));
  assert.equal(trailLine(trailSteps(ten, '2026-12-01')), '10 steps on the trail');
  assert.equal(trailLine(trailSteps(ten, '2027-01-03')), '2 steps walked');
  assert.equal(trailLine(trailSteps(ten, '2027-01-06')), '5 steps to go');
  assert.equal(trailLine(trailSteps(ten, '2027-01-10')), '1 step to go');
  assert.equal(trailLine(trailSteps(ten, '2027-02-01')), 'The whole trail walked');
});

test('#43: sessions together only goes up and never mentions what was missed', () => {
  assert.equal(togetherLine(0), 'Your first session together is the next one.');
  assert.equal(togetherLine(1), 'One session together');
  assert.equal(togetherLine(23), '23 sessions together');
});

test('#43: the sport sets the words; the athlete can rename them', () => {
  assert.deepEqual(wordsFor('run'), { light: 'easy run', hard: 'intervals', big: 'long run' });
  assert.deepEqual(wordsFor('lift', { big: '  PR day ' }), { light: 'technique', hard: 'heavy day', big: 'PR day' });
  assert.deepEqual(wordsFor('nonsense'), DEFAULT_WORDS.other);
  assert.equal(sessionName(wordsFor('other'), 'big'), 'big one');
  assert.equal(sessionName(wordsFor('swim'), 'hard'), 'sets');
  assert.equal(withArticle('easy run'), 'an easy run');
  assert.equal(withArticle('heavy day'), 'a heavy day');
});

test('words that take no article stay bare', () => {
  assert.equal(withArticle('intervals'), 'intervals');
  assert.equal(withArticle('technique'), 'technique');
  assert.equal(withArticle('heavy day'), 'a heavy day');
});

test('the bar fills with the steps walked, done or not', () => {
  assert.equal(trailShare([]), 0);
  assert.equal(trailShare(trailSteps([s('2027-01-01', true), s('2027-01-02'), s('2027-01-03'), s('2027-01-04')], '2027-01-03')), 0.5);
});
