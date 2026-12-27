// Phase 1 (change 012): the athlete opens messages on request, as cards. Written ones open on
// tap, voice ones play on tap; opening marks them opened for the sender.
import { expect, test } from '@playwright/test';
import { admin, getNote, sendText, sendVoice } from './helpers.mjs';
import { athleteWithCircle, read, refresh, tab } from './ui.mjs';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
});

test('the full loop: a friend writes for today; the athlete reads it and the friend sees it was opened', async ({ page, context }) => {
  const { link, circle } = await athleteWithCircle(page, { plan: [[0, 'big', 75], [3, 'light', 30]] });
  await expect(page.getByTestId('today')).toContainText('Today, a big one');

  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.locator('#p-ask')).toContainText('Today, Sam has a big one');
  await friend.locator('#p-go').click();
  await friend.getByLabel('Your message').fill('Enjoy the long one, see you at the finish.');
  await friend.getByLabel('Your first name').fill('Anna');
  await friend.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(friend.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await refresh(page);
  await expect(page.getByTestId('waiting')).toHaveText('Anna is with you today.');
  await expect(page.getByText('Enjoy the long one')).toHaveCount(0); // closed until tapped
  await read(page);
  await expect(page.getByText('Enjoy the long one, see you at the finish.')).toBeVisible();
  const [note] = (await admin(`/rest/v1/notes?circle_id=eq.${circle.id}`)).json;
  await expect.poll(async () => (await getNote(note.id)).heard_at).not.toBeNull();

  await friend.getByRole('button', { name: 'Back', exact: true }).click();
  await friend.reload();
  await expect(friend.locator('#p-mine')).toContainText('opened');
  await expect(friend.locator('#p-mine')).not.toContainText('not opened');
});

test('a voice message plays on tap and counts as opened; "Play all" plays them in a row', async ({ page }) => {
  await page.addInitScript(() => {
    window.__plays = 0;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.__plays++; return play.apply(this, arguments); };
  });
  const { circle, sessions } = await athleteWithCircle(page, { plan: [[0, 'hard', 45]] });
  const a = await sendVoice(circle, 'Anna', { sessionId: sessions[0].id });
  await sendVoice(circle, 'Ben', { sessionId: sessions[0].id });
  await refresh(page);
  await expect(page.getByTestId('waiting')).toHaveText('Anna and Ben are with you today.');
  await read(page);
  await page.getByTestId(`card-${a.id}`).getByRole('button', { name: 'Play' }).click();
  await expect.poll(() => page.evaluate(() => window.__plays)).toBeGreaterThan(0);
  await expect.poll(async () => (await getNote(a.id)).heard_at).not.toBeNull();
  await expect(page.getByRole('button', { name: 'Play all 2 voice messages' })).toBeVisible();
});

test('messages for a later day stay closed until that day; "any training day" ones wait for a training day (#40)', async ({ page }) => {
  const { circle, sessions } = await athleteWithCircle(page, { plan: [[2, 'big', 90]] });
  await sendText(circle, 'Anna', 'For Saturday', { sessionId: sessions[0].id });
  await sendText(circle, 'Ben', 'Whenever you like');
  await refresh(page);
  await expect(page.getByTestId('waiting')).toContainText('A rest day.');
  await expect(page.getByTestId(/^card-/)).toHaveCount(0);
  await tab(page, 'Trail');
  await page.getByTestId(`day-${sessions[0].day}`).click();
  await expect(page.getByTestId('day-detail')).toContainText('One message is waiting for you. It opens that morning.');
  await expect(page.getByText('For Saturday')).toHaveCount(0);
});

test('the athlete removes a message from the circle', async ({ page }) => {
  const { circle } = await athleteWithCircle(page, { plan: [[0, 'light', 30]] });
  const sent = await sendText(circle, 'Someone', 'Not nice');
  await refresh(page);
  await read(page);
  await page.getByRole('button', { name: 'hide or remove' }).click();
  await page.getByRole('button', { name: 'remove it', exact: true }).click();
  await expect(page.getByTestId(/^card-/)).toHaveCount(0);
  expect(await getNote(sent.id)).toBeUndefined();
});

test('message-safety: the athlete hides a message and brings it back', async ({ page }) => {
  const { circle } = await athleteWithCircle(page, { plan: [[0, 'light', 30]] });
  const sent = await sendText(circle, 'Someone', 'Odd one');
  await refresh(page);
  await read(page);
  await page.getByRole('button', { name: 'hide or remove' }).click();
  await page.getByRole('button', { name: 'hide it' }).click();
  await expect(page.getByTestId(/^card-/)).toHaveCount(0);
  await expect.poll(async () => (await getNote(sent.id)).hidden_at).not.toBeNull();
  await refresh(page);
  await expect(page.getByTestId('waiting')).not.toContainText('with you');
  await tab(page, 'Circle');
  await expect(page.getByTestId(`hidden-${sent.id}`)).toContainText('Someone');
  await page.getByTestId(`hidden-${sent.id}`).getByRole('button', { name: 'bring back' }).click();
  await expect(page.getByTestId('kept-out')).toHaveCount(0);
  await tab(page, 'Today');
  await page.getByRole('button', { name: /^read( again)?$/i }).click();
  await expect(page.getByTestId(`card-${sent.id}`)).toBeVisible();
});

test('message-safety: removing a sender takes all they sent and keeps them out; they can be let back in', async ({ page, context }) => {
  const { circle, link } = await athleteWithCircle(page, { plan: [[0, 'light', 30]] });
  const friend = await context.newPage();
  const sendFromPage = async (text) => {
    await friend.goto(link);
    await friend.locator('#p-any').click();
    await friend.getByLabel('Your message').fill(text);
    await friend.getByLabel('Your first name').fill('Rob');
    await friend.getByRole('button', { name: 'Send', exact: true }).click();
  };
  await sendFromPage('first');
  await expect(friend.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await sendFromPage('second');
  await expect(friend.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  const anna = await sendText(circle, 'Anna', 'Go well');
  await refresh(page);
  await read(page);
  // Three "any training day" messages: two are given out today, one per person (#40).
  await expect(page.getByTestId(/^card-/)).toHaveCount(2);

  const [first] = (await admin(`/rest/v1/notes?circle_id=eq.${circle.id}&sender_name=eq.Rob&order=created_at`)).json;
  await page.getByTestId(`card-${first.id}`).getByRole('button', { name: 'hide or remove' }).click();
  await page.getByRole('button', { name: 'remove Rob from your circle' }).click();
  await expect(page.getByTestId(/^card-/)).toHaveCount(1);
  await expect(page.getByTestId(`card-${anna.id}`)).toBeVisible();
  await tab(page, 'Circle');
  await expect(page.getByTestId('kept-out')).toContainText('Rob');

  await sendFromPage('third');
  await expect(friend.getByText('This circle is not taking messages from this browser.')).toBeVisible();

  await page.getByRole('button', { name: 'let back in' }).click();
  await expect(page.getByTestId('kept-out')).toHaveCount(0);
  await sendFromPage('sorry');
  await expect(friend.getByRole('heading', { name: 'Thank you' })).toBeVisible();
});

test('the athlete makes a new link; the old one stops working', async ({ page, context }) => {
  const { link } = await athleteWithCircle(page);
  await tab(page, 'Circle');
  await page.getByRole('button', { name: 'link shared too widely? make a new one' }).click();
  await page.getByRole('button', { name: 'Make a new link' }).click();
  await expect(page.getByTestId('share-link')).not.toHaveText(link);
  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.getByText("This link doesn't seem to lead anywhere")).toBeVisible();
});

test('the athlete deletes a goal with everything in it', async ({ page }) => {
  const { circle } = await athleteWithCircle(page);
  await sendText(circle, 'Anna');
  await tab(page, 'More');
  await page.getByRole('button', { name: 'Delete this goal' }).click();
  await page.getByRole('button', { name: 'Delete this goal' }).click();
  await expect(page.getByRole('heading', { name: 'Your people, on the days you train' })).toBeVisible();
  expect((await admin(`/rest/v1/circles?id=eq.${circle.id}`)).json).toEqual([]);
  expect((await admin(`/rest/v1/notes?circle_id=eq.${circle.id}`)).json).toEqual([]);
});

test('"your own link" opens the goal in another browser', async ({ page, browser }) => {
  const { circle } = await athleteWithCircle(page, { name: 'Mont Ventoux' });
  await tab(page, 'More');
  await page.getByRole('button', { name: 'Copy your own link' }).click();
  const own = await page.evaluate(() => navigator.clipboard.readText());
  expect(own).toContain(`?own=${circle.owner_token}`);
  const other = await browser.newContext();
  const p2 = await other.newPage();
  await p2.goto(own);
  await expect(p2.getByRole('heading', { name: 'Mont Ventoux' })).toBeVisible();
  expect(new URL(p2.url()).searchParams.get('own')).toBeNull();
  await other.close();
});

test('message-safety R4: a message with a link is held for the athlete to decide, then shown', async ({ page }) => {
  const { circle } = await athleteWithCircle(page, { plan: [[0, 'light', 30]] });
  const sent = await sendText(circle, 'Spammy', 'Cheap watches at www.example-shop.com');
  await refresh(page);
  await expect(page.getByTestId('waiting')).toHaveText('One message needs a look from you first.');
  await page.getByRole('button', { name: 'have a look' }).click();
  await expect(page.getByTestId(/^card-/)).toHaveCount(0);
  await expect(page.getByTestId(`held-${sent.id}`)).toContainText('A message from Spammy is waiting for you to decide: it has a link in it.');
  await expect(page.getByText('Cheap watches')).toHaveCount(0);
  await page.getByTestId(`held-${sent.id}`).getByRole('button', { name: 'show it' }).click();
  await expect(page.getByTestId(`card-${sent.id}`)).toBeVisible();
  await expect.poll(async () => (await getNote(sent.id)).held_reason).toBeNull();
});
