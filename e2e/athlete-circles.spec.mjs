// Capability scenarios for `circles`, `plan` (athlete side) and `share-links` R1, driven
// through the athlete app's web build.
import { expect, test } from '@playwright/test';
import { ATHLETE_URL, SUPPORTER_URL } from './local.mjs';
import { admin, day, sendText } from './helpers.mjs';
import { athleteWithCircle, createCircle, pickDay, refresh, tab } from './ui.mjs';

test('circles R2: a fresh install lands in the app with no login', async ({ page }) => {
  await page.goto(ATHLETE_URL);
  await expect(page.getByRole('heading', { name: 'Your people, on the days you train' })).toBeVisible();
  await expect(page.getByLabel(/password|email/i)).toHaveCount(0);
});

test('circles R1 + plan R1 + share-links R1: a goal, a usual week, a trail and a link', async ({ page, context }) => {
  await page.goto(ATHLETE_URL);
  await createCircle(page, { who: 'Sam', name: 'My first 10K', date: ['13', '6', '2027'] });
  await expect(page.getByRole('heading', { name: 'Your usual week' })).toBeVisible();
  await page.getByRole('button', { name: 'Make my trail' }).click();

  // First thing after making a goal: the link to send.
  await expect(page.getByRole('heading', { name: 'Your circle' })).toBeVisible();
  const link = await page.getByTestId('share-link').innerText();
  expect(link).toMatch(new RegExp(`^${SUPPORTER_URL}/\\?c=[0-9a-f]{20}$`));
  const [circle] = (await admin(`/rest/v1/circles?share_token=eq.${new URL(link).searchParams.get('c')}`)).json;
  const sessions = (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}&order=day`)).json;
  expect(sessions.length).toBeGreaterThanOrEqual(35);
  expect(sessions.at(-1).day > '2027-06-05' && sessions.at(-1).day <= '2027-06-13').toBe(true); // all the way to the goal
  expect(new Set(sessions.map((s) => s.kind))).toEqual(new Set(['light', 'hard', 'big']));

  // One tap copies the link.
  await page.getByRole('button', { name: 'Send your link' }).click();
  await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  // Today: the goal, its date, and nothing waiting yet.
  await tab(page, 'Today');
  await expect(page.getByRole('heading', { name: 'My first 10K' })).toBeVisible();
  await expect(page.getByText('13 June')).toBeVisible();
  await expect(page.getByTestId('waiting')).toContainText(/Messages for today show up here|A rest day/);
  await tab(page, 'Trail');
  await expect(page.getByTestId('together-head')).toHaveText('Your first session together is the next one.');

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
  await tab(page, 'More');
  await page.getByRole('button', { name: 'Another goal' }).click();
  await createCircle(page, { name: 'Ride to the coast', date: ['1', '7', '2027'] });
  await page.getByRole('button', { name: 'Make my trail' }).click();
  expect(await page.getByTestId('share-link').innerText()).not.toBe(first.link);

  // Relaunch: same athlete, same goals.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Open A first 10K' })).toBeVisible();
  await page.getByRole('button', { name: 'Open Ride to the coast' }).click();
  await expect(page.getByRole('heading', { name: 'Ride to the coast' })).toBeVisible();
  await tab(page, 'More');
  await page.getByRole('button', { name: 'All your goals' }).click();
  await page.getByRole('button', { name: 'Open A first 10K' }).click();
  await tab(page, 'Circle');
  await expect(page.getByTestId('share-link')).toHaveText(first.link);

  // Another athlete on another phone sees none of it.
  const other = await (await browser.newContext()).newPage();
  await other.goto(ATHLETE_URL);
  await expect(other.getByRole('heading', { name: 'Your people, on the days you train' })).toBeVisible();
  await expect(other.getByText('10K')).toHaveCount(0);
});

test('#43: the trail has a step per session; tap one to see it, and take it off', async ({ page }) => {
  const { circle, sessions } = await athleteWithCircle(page, { plan: [[2, 'hard', 45], [4, 'big', 90]] });
  await tab(page, 'Trail');
  await expect(page.getByTestId('trail-line')).toHaveText('2 steps on the trail');
  await pickDay(page, 2);
  await expect(page.getByTestId('day-detail')).toContainText('a hard one');
  await expect(page.getByTestId('day-detail')).toContainText('45 minutes. No one has left a message for this day yet.');
  await page.getByRole('button', { name: 'take this day off' }).click();
  await expect(page.getByTestId(`day-${sessions[0].day}`)).toHaveCount(0);
  const rows = (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}`)).json;
  expect(rows.map((s) => s.day)).toEqual([sessions[1].day]);
});

test('#43: the sport sets the session words, and the athlete can rename them', async ({ page }) => {
  const { circle } = await athleteWithCircle(page, { plan: [[0, 'big', 90]] });
  await expect(page.getByTestId('today')).toContainText('Today, a big one');
  await tab(page, 'Trail');
  await page.getByRole('button', { name: 'Change the sport or the words' }).click();
  await page.getByRole('button', { name: 'Running' }).click();
  await page.getByLabel('A big session').fill('Sunday long run');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('session-words')).toHaveCount(0);
  await tab(page, 'Today');
  await expect(page.getByTestId('today')).toContainText('Today, a Sunday long run');
  const [row] = (await admin(`/rest/v1/circles?id=eq.${circle.id}&select=sport,session_words`)).json;
  expect(row).toEqual({ sport: 'run', session_words: { big: 'Sunday long run' } });
});

test('#42: How did it go? A photo and a line, with who backed the session', async ({ page }) => {
  const { circle, sessions } = await athleteWithCircle(page, { plan: [[0, 'hard', 45]] });
  await sendText(circle, 'Anna', 'Go well!', { sessionId: sessions[0].id });
  await sendText(circle, 'Ben', 'You have this.', { sessionId: sessions[0].id });
  await refresh(page);
  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await tab(page, 'Today');
  await page.getByTestId('how-did-it-go').click();
  await expect(page.getByTestId('post-send')).toBeDisabled();
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 2400; c.height = 1800;
    const g = c.getContext('2d'); g.fillStyle = '#D2553A'; g.fillRect(0, 0, 2400, 1800);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.getByTestId('photo-input').setInputFiles({ name: 'run.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.getByTestId('photo-preview')).toBeVisible();
  await page.getByLabel(/A line, if you like/).fill('Legs gone, head good.');
  await page.getByTestId('post-send').click();
  await expect(page.getByTestId('post-line')).toHaveText('Legs gone, head good.');
  await expect(page.getByTestId('post-backers')).toHaveText('Anna and Ben were with Sam today');
  await expect(page.getByTestId('post-photo')).toBeVisible();
  const [post] = (await admin(`/rest/v1/posts?circle_id=eq.${circle.id}`)).json;
  expect(post.photo_path).toMatch(new RegExp(`^${circle.id}/[0-9a-f-]{36}\\.jpg$`));
  const photo = await admin(`/storage/v1/object/photos/${post.photo_path}`);
  expect(photo.ok).toBe(true);
  expect((await admin(`/rest/v1/sessions?id=eq.${sessions[0].id}&select=done_at`)).json[0].done_at).toBeTruthy();

  await page.getByRole('button', { name: 'take this post down' }).click();
  await expect(page.getByTestId('post-composer')).toBeVisible();
  await expect.poll(async () => (await admin(`/rest/v1/posts?circle_id=eq.${circle.id}`)).json.length).toBe(0);
});

test('#42: a line alone is fine; Not today tells no one; a late post from a past day', async ({ page }) => {
  const { circle, sessions } = await athleteWithCircle(page, { plan: [[-1, 'light', 30], [0, 'big', 90]] });
  await page.getByTestId('not-today').click();
  await expect(page.getByTestId('waiting')).toContainText('Not today');
  expect((await admin(`/rest/v1/sessions?id=eq.${sessions[1].id}&select=not_today_at`)).json[0].not_today_at).toBeTruthy();

  await pickDay(page, -1);
  await page.getByTestId('day-post').click();
  await page.getByLabel(/A line, if you like/).fill('Pool. No photos allowed.');
  await page.getByTestId('post-send').click();
  await expect(page.getByTestId('post-line')).toHaveText('Pool. No photos allowed.');
  const [post] = (await admin(`/rest/v1/posts?circle_id=eq.${circle.id}`)).json;
  expect(post).toMatchObject({ session_id: sessions[0].id, photo_path: null });
});

test('plan R1: the usual week can be changed later', async ({ page }) => {
  const { circle } = await athleteWithCircle(page);
  const mondays = async () => (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}`)).json.filter((s) => new Date(s.day + 'T00:00:00Z').getUTCDay() === 1);
  expect(await mondays()).toHaveLength(0);

  await tab(page, 'Trail');
  await page.getByRole('button', { name: 'Set your usual week' }).click();
  await page.getByRole('button', { name: 'Mon: rest' }).click();              // rest -> light
  await page.getByRole('button', { name: 'Mon length: 30 min' }).click();     // 30 -> 45 min
  await page.getByRole('button', { name: 'Tue: hard one' }).click();          // hard -> big
  await page.getByRole('button', { name: 'Tue: big one' }).click();           // big -> rest
  await page.getByRole('button', { name: 'Make my trail' }).click();
  await expect(page.getByTestId('trail')).toBeVisible();

  const mon = await mondays();
  expect(mon.length).toBeGreaterThanOrEqual(11);
  expect(mon[0]).toMatchObject({ kind: 'light', minutes: 45 });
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
  await tab(page, 'Trail');
  await page.getByRole('button', { name: 'Bring in your plan from a calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Bring in your plan' })).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'or choose a calendar file (.ics)' }).click();
  await (await chooser).setFiles({ name: 'plan.ics', mimeType: 'text/calendar', buffer: Buffer.from(trainingCalendar()) });
  await expect(page.getByTestId('import-done')).toContainText('3 training days are in your calendar.');
  const rows = (await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}&day=gte.${day(0)}&order=day`)).json;
  expect(rows.map((s) => [s.day, s.kind, s.minutes])).toEqual([[day(2), 'hard', 45], [day(4), 'light', 40], [day(6), 'big', 105]]);
  await page.getByRole('button', { name: 'See your trail' }).click();
  await expect(page.getByTestId('trail')).toBeVisible();
});

test('plan R6: bring in a plan from a calendar link, and say so when a link is not a calendar', async ({ page }) => {
  // The link is fetched by the plan-import edge function; here it answers for it.
  let body = { ics: trainingCalendar() };
  await page.route('**/functions/v1/plan-import', (route) => route.fulfill(
    body.ics ? { status: 200, contentType: 'application/json', body: JSON.stringify(body) } : { status: 422, contentType: 'application/json', body: JSON.stringify(body) },
  ));
  const { circle } = await athleteWithCircle(page);
  await tab(page, 'Trail');
  await page.getByRole('button', { name: 'Bring in your plan from a calendar' }).click();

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

test('#55: the evening reminder opens "How did it go?", where "not today" is one tap', async ({ page }) => {
  const { circle, sessions } = await athleteWithCircle(page, { plan: [[0, 'hard', 45]] });
  // A message still waiting must not get in the way.
  await sendText(circle, 'Anna', 'Go well!', { sessionId: sessions[0].id });
  const reminder = `${ATHLETE_URL}/?howdiditgo=${day(0)}&goal=${circle.id}`;
  await page.goto(reminder);
  await expect(page.getByTestId('post-composer')).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
  await page.getByTestId('post-not-today').click();
  await expect(page.getByTestId('today')).toBeVisible();
  expect((await admin(`/rest/v1/sessions?id=eq.${sessions[0].id}&select=not_today_at`)).json[0].not_today_at).toBeTruthy();

  // Going back from it stays back.
  await page.goto(reminder);
  await page.getByRole('button', { name: 'back', exact: true }).click();
  await refresh(page);
  await expect(page.getByTestId('post-composer')).toHaveCount(0);
});
