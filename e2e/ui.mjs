// Shared steps for driving the athlete app's web build in the e2e specs.
import { expect } from '@playwright/test';
import { ATHLETE_URL } from './local.mjs';
import { admin, day, seedSession } from './helpers.mjs';

export async function createCircle(page, { who = 'Sam', name = 'My first 10K', date = ['13', '6', '2027'] } = {}) {
  const start = page.getByRole('button', { name: 'Set your goal' });
  await expect(start.or(page.getByLabel('Your first name'))).toBeVisible();
  if (await start.isVisible()) await start.click();      // the first screen, once
  await page.getByLabel('Your first name').fill(who);
  await page.getByLabel('Your goal').fill(name);
  // The web build uses the browser's date picker.
  await page.getByLabel('The day').fill(date[0] ? `${date[2]}-${date[1].padStart(2, '0')}-${date[0].padStart(2, '0')}` : '');
  await page.getByRole('button', { name: 'Begin' }).click();
}

/**
 * A fresh athlete with a goal. `plan` replaces the usual week with exact sessions:
 * [[daysFromToday, kind, minutes], ...]. Returns the share link, the circle row and the sessions.
 */
export async function athleteWithCircle(page, { name = 'My first 10K', who = 'Sam', plan = null } = {}) {
  await page.goto(ATHLETE_URL);
  await createCircle(page, { name, who });
  await page.getByRole('button', { name: 'Make my trail' }).click();
  // A new goal starts at the circle, with the link to send.
  const link = await page.getByTestId('share-link').innerText();
  const share_token = new URL(link).searchParams.get('c');
  const [circle] = (await admin(`/rest/v1/circles?share_token=eq.${share_token}`)).json;
  let sessions = [];
  if (plan) {
    await admin(`/rest/v1/sessions?circle_id=eq.${circle.id}`, { method: 'DELETE' });
    for (const [offset, kind, minutes] of plan) sessions.push(await seedSession(circle, offset, kind, minutes));
  }
  await refresh(page);
  return { link, circle, sessions };
}

/** Go to one of the four places in a goal, from wherever the test is. */
export async function tab(page, name) {
  const there = page.getByRole('tab', { name }), back = page.getByRole('button', { name: 'back', exact: true });
  await expect(there.or(back)).toBeVisible();
  if (await back.isVisible()) await back.click();
  await there.click();
}
/** Opening Today looks for new messages. */
export async function refresh(page) {
  const looked = page.waitForResponse((r) => r.url().includes('/rest/v1/posts'));
  await tab(page, 'Today');
  await looked;
}
export const read = (page) => page.getByRole('button', { name: 'Read', exact: true }).click();
export async function pickDay(page, offset) { await tab(page, 'Trail'); await page.getByTestId(`day-${day(offset)}`).click(); }

/** The first day from tomorrow on that the default usual week (Tue, Thu, Sun) leaves free. */
export function freeDayOffset() {
  for (let o = 1; o < 7; o++) {
    const wd = new Date(Date.now() + o * 864e5).getDay(); // 0 Sunday
    if (![0, 2, 4].includes(wd)) return o;
  }
  return 1;
}
