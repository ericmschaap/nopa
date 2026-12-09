// Capability scenarios for `circles`, `plan` (athlete side) and `share-links` R1, driven
// through the athlete app's web build.
import { expect, test } from '@playwright/test';
import { ATHLETE_URL, SUPPORTER_URL } from './local.mjs';
import { admin, day } from './helpers.mjs';
import { athleteWithCircle, createCircle, freeDayOffset, pickDay } from './ui.mjs';

test('circles R2: a fresh install lands in the app with no login', async ({ page }) => {
  await page.goto(ATHLETE_URL);
  await expect(page.getByRole('heading', { name: 'Your people, on the days you train' })).toBeVisible();
  await expect(page.getByLabel(/password|email/i)).toHaveCount(0);
});

test('circles R1 + plan R1 + share-links R1: a goal, a usual week, a calendar and a link', async ({ page, context }) => {
  await page.goto(ATHLETE_URL);
  await createCircle(page, { who: 'Sam', name: 'My first 10K', date: ['13', '6', '2027'] });
  await expect(page.getByRole('heading', { name: 'Your usual week' })).toBeVisible();
  await page.getByRole('button', { name: 'Fill my calendar' }).click();

  await expect(page.getByRole('heading', { name: 'My first 10K' })).toBeVisible();
  await expect(page.getByText('13 June 2027')).toBeVisible();
  await expect(page.getByTestId('together-head')).toHaveText('No one yet');
  // Today comes first; nothing is waiting yet.
  await expect(page.getByTestId('today')).toContainText('Today');
  await expect(page.getByTestId('waiting')).toContainText(/Nothing yet today|A rest day/);

  const link = await page.getByTestId('share-link').innerText();
  expect(link).toMatch(new RegExp(`^${SUPPORTER_URL}/\\?c=[0-9a-f]{20}$`));
  const [circle] = (await admin(`/rest/v1/circles?share_token=eq.${new URL(link).searchParams.get('c')}`)).json;
  const sessions = (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}&order=day`)).json;
  expect(sessions.length).toBeGreaterThanOrEqual(35);
  expect(sessions.at(-1).day > '2027-06-05' && sessions.at(-1).day <= '2027-06-13').toBe(true); // all the way to the goal
  expect(new Set(sessions.map((s) => s.kind))).toEqual(new Set(['easy', 'hard', 'long']));

  // One tap copies the link.
  await page.getByRole('button', { name: 'Send your link' }).click();
  await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  // And the link really opens this goal for a supporter.
  const supporter = await context.newPage();
  await supporter.goto(link);
  await expect(supporter.getByText('Sam is working towards')).toBeVisible();
  await expect(supporter.getByRole('heading', { name: 'My first 10K' })).toBeVisible();
});

test('circles R1: a missing first name, goal or date, a wrong date or a past date create nothing', async ({ page }) => {
  await page.goto(ATHLETE_URL);
  await createCircle(page, { who: '' });
  await expect(page.getByRole('alert')).toContainText('first name');
  await createCircle(page, { name: '' });
  await expect(page.getByRole('alert')).toHaveText('Give your goal a name.');
  await createCircle(page, { date: ['', '', ''] });
  await expect(page.getByRole('alert')).toContainText('Add the day');
  await createCircle(page, { date: ['1', '1', '2020'] });
  await expect(page.getByRole('alert')).toContainText('already passed');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your people, on the days you train' })).toBeVisible();
});

test('circles R3: several goals for one athlete, kept across launches, invisible to another athlete', async ({ page, browser }) => {
  const first = await athleteWithCircle(page, { name: 'A first 10K' });
  await page.getByRole('button', { name: 'another goal' }).click();
  await createCircle(page, { name: 'Ride to the coast', date: ['1', '7', '2027'] });
  await page.getByRole('button', { name: 'Fill my calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Ride to the coast' })).toBeVisible();
  expect(await page.getByTestId('share-link').innerText()).not.toBe(first.link);

  // Relaunch: same athlete, same goals.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Open A first 10K' })).toBeVisible();
  await page.getByRole('button', { name: 'Open Ride to the coast' }).click();
  await expect(page.getByRole('heading', { name: 'Ride to the coast' })).toBeVisible();
  await page.getByRole('button', { name: 'all your goals' }).click();
  await page.getByRole('button', { name: 'Open A first 10K' }).click();
  await expect(page.getByTestId('share-link')).toHaveText(first.link);

  // Another athlete on another phone sees none of it.
  const other = await (await browser.newContext()).newPage();
  await other.goto(ATHLETE_URL);
  await expect(other.getByRole('heading', { name: 'Your people, on the days you train' })).toBeVisible();
  await expect(other.getByText('10K')).toHaveCount(0);
});

test('plan R2: tap a free day to add a session, and take a day off again', async ({ page }) => {
  const { circle } = await athleteWithCircle(page);
  const offset = freeDayOffset();
  await pickDay(page, offset);
  await expect(page.getByTestId('day-detail')).toContainText('Nothing planned. Add a session?');
  await page.getByTestId('day-detail').getByRole('button', { name: 'a hard one' }).click();
  await expect(page.getByTestId('day-detail')).toContainText('a hard one');
  await expect(page.getByTestId('day-detail')).toContainText('45 minutes. No one has left a message for this day yet.');
  let rows = (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}&day=eq.${day(offset)}`)).json;
  expect(rows.map((s) => [s.kind, s.minutes])).toEqual([['hard', 45]]);

  await page.getByRole('button', { name: 'take this day off' }).click();
  await expect(page.getByTestId('day-detail')).toContainText('Nothing planned. Add a session?');
  rows = (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}&day=eq.${day(offset)}`)).json;
  expect(rows).toEqual([]);
});

test('plan R1: the usual week can be changed later', async ({ page }) => {
  const { circle } = await athleteWithCircle(page);
  const mondays = async () => (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}`)).json.filter((s) => new Date(s.day + 'T00:00:00Z').getUTCDay() === 1);
  expect(await mondays()).toHaveLength(0);

  await page.getByRole('button', { name: 'set your usual week' }).click();
  await page.getByRole('button', { name: 'Mon: rest' }).click();              // rest -> an easy one
  await page.getByRole('button', { name: 'Mon length: 30 min' }).click();     // 30 -> 45 min
  await page.getByRole('button', { name: 'Tue: a hard one' }).click();        // hard -> a long one
  await page.getByRole('button', { name: 'Tue: a long one' }).click();        // long -> rest
  await page.getByRole('button', { name: 'Fill my calendar' }).click();
  await expect(page.getByTestId('together')).toBeVisible();

  const mon = await mondays();
  expect(mon.length).toBeGreaterThanOrEqual(11);
  expect(mon[0]).toMatchObject({ kind: 'easy', minutes: 45 });
  const all = (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}`)).json;
  expect(all.filter((s) => new Date(s.day + 'T00:00:00Z').getUTCDay() === 2)).toHaveLength(0);
});

// A calendar as Runna or TrainingPeaks would give it, relative to today.
function trainingCalendar() {
  const d = (n) => day(n).replaceAll('-', '');
  const ev = (n, summary, extra = []) => ['BEGIN:VEVENT', `UID:${n}@test`, `DTSTART;VALUE=DATE:${d(n)}`, `SUMMARY:${summary}`, ...extra, 'END:VEVENT'];
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', ...ev(2, 'Threshold 5×5 min'), ...ev(4, 'Easy run 40 min'), ...ev(6, 'Long run 1:45:00'), ...ev(7, 'Rest day'), 'END:VCALENDAR'].join('\r\n');
}

test('plan R6: bring in a plan from a calendar file, in one tap', async ({ page }) => {
  const { circle } = await athleteWithCircle(page);
  await page.getByRole('button', { name: 'bring in your plan from a calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Bring in your plan' })).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'or choose a calendar file (.ics)' }).click();
  await (await chooser).setFiles({ name: 'plan.ics', mimeType: 'text/calendar', buffer: Buffer.from(trainingCalendar()) });
  await expect(page.getByTestId('import-done')).toContainText('3 training days are in your calendar.');
  const rows = (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}&day=gte.${day(0)}&order=day`)).json;
  expect(rows.map((s) => [s.day, s.kind, s.minutes])).toEqual([[day(2), 'hard', 45], [day(4), 'easy', 40], [day(6), 'long', 105]]);
  await page.getByRole('button', { name: 'See your calendar' }).click();
  await expect(page.getByTestId('together')).toBeVisible();
});

test('plan R6: bring in a plan from a calendar link, and say so when a link is not a calendar', async ({ page }) => {
  // The link is fetched by the plan-import edge function; here it answers for it.
  let body = { ics: trainingCalendar() };
  await page.route('**/functions/v1/plan-import', (route) => route.fulfill(
    body.ics ? { status: 200, contentType: 'application/json', body: JSON.stringify(body) } : { status: 422, contentType: 'application/json', body: JSON.stringify(body) },
  ));
  const { circle } = await athleteWithCircle(page);
  await page.getByRole('button', { name: 'bring in your plan from a calendar' }).click();

  await page.getByTestId('import-link').fill('https://example.com/not-a-calendar');
  body = { error: 'not_a_calendar' };
  await page.getByRole('button', { name: 'Bring it in' }).click();
  await expect(page.getByRole('alert')).toContainText('That opens a page, not a calendar.');

  body = { ics: trainingCalendar() };
  await page.getByTestId('import-link').fill('webcal://www.example.com/plan.ics');
  await page.getByRole('button', { name: 'Bring it in' }).click();
  await expect(page.getByTestId('import-done')).toContainText('3 training days are in your calendar.');
  const rows = (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}&day=gte.${day(0)}`)).json;
  expect(rows).toHaveLength(3);
});
