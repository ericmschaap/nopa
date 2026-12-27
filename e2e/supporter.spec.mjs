// Capability scenarios for `recording`, the supporter half of `share-links`, and the plan as
// a supporter sees it, driven through the real supporter page. Messages are text only for now (#41).
import { expect, test } from '@playwright/test';
import { SERVICE_ROLE_KEY, SUPABASE_URL, SUPPORTER_URL } from './local.mjs';
import { admin, day, newAthlete, rpc, seedCircle, seedSession, sendNote } from './helpers.mjs';

let circle, hard, long;
const link = (token) => `${SUPPORTER_URL}/?c=${token}`;
const notesOf = async (c) => (await admin(`/rest/v1/notes?circle_id=eq.${c.id}&order=created_at`)).json;
const cell = (page, offset) => page.locator(`[data-day="${day(offset)}"]`);

test.beforeEach(async () => {
  circle = await seedCircle(await newAthlete(), { name: 'My first 10K', finish_date: '2027-06-13', athlete_name: 'Sam' });
  hard = await seedSession(circle, 1, 'hard', 45);
  long = await seedSession(circle, 3, 'big', 75);
});

/** Pick tomorrow's hard one and get to the message (writing is the default). */
async function openMessage(page) {
  await expect(page.locator('#p-ask')).toHaveText('Tomorrow, Sam has a hard one.');   // the next session, without choosing
  await page.locator('#p-go').click();
  await expect(page.getByRole('heading', { name: "For tomorrow's hard one" })).toBeVisible();
}
test('share-links R2: the link shows whose goal it is, the goal and the day, with no account', async ({ page }) => {
  await page.goto(link(circle.share_token));
  await expect(page.getByText('Sam is working towards')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'My first 10K' })).toBeVisible();
  await expect(page.getByText('13 June')).toBeVisible();
  await expect(page.locator('#p-ask')).toHaveText('Tomorrow, Sam has a hard one.');
  await expect(page.getByText('Leave a few words, and Sam reads them that morning.')).toBeVisible();
});

test('share-links R3: an unknown or missing token fails gently', async ({ page }) => {
  for (const url of [link('doesnotexist'), SUPPORTER_URL]) {
    await page.goto(url);
    await expect(page.getByText("This link doesn't seem to lead anywhere")).toBeVisible();
    await expect(page.getByRole('button', { name: 'Record', exact: true })).toBeHidden();
  }
});

test('plan R4 + R5 (#43): the coming sessions, in the sport\'s words, show where someone is already there', async ({ page }) => {
  await sendNote(circle, 'Anna', { sessionId: long.id });
  await sendNote(circle, 'Mum', { sessionId: long.id });
  await admin(`/rest/v1/sessions?id=eq.${hard.id}`, { method: 'PATCH', body: { title: '6 x 800 m' } });
  await page.goto(link(circle.share_token));
  await expect(page.locator('#p-ask')).toHaveText('Tomorrow, Sam has a hard one: 6 x 800 m.');
  await expect(page.locator('#p-why')).toContainText('No one is there yet.');
  await expect(page.getByRole('button', { name: 'Be the first' })).toBeVisible();

  await expect(cell(page, 1)).toBeHidden();                                // one session at a time, until asked
  await page.getByRole('button', { name: 'another day' }).click();
  await expect(cell(page, 3)).toContainText('big one');
  await expect(cell(page, 3)).toContainText('2 are there');
  await expect(cell(page, 1)).toContainText('Tomorrow: hard one, 6 x 800 m');
  await expect(cell(page, 1)).toContainText('open');                       // a session with no one yet
  await expect(cell(page, 2)).toHaveCount(0);                              // not a training day
  await expect(page.locator('#together-head')).toBeHidden();              // nothing to count yet

  await cell(page, 3).click();
  await expect(page.locator('#p-why')).toContainText('2 people are already there.');
  await expect(page.getByRole('button', { name: 'Be there too' })).toBeVisible();
  // Never who.
  await expect(page.locator('main')).not.toContainText(/Anna|Mum/);
});

test('text only (#41): no recorder, and the limit of 280 characters is said plainly', async ({ page }) => {
  await page.goto(link(circle.share_token));
  await openMessage(page);
  await expect(page.getByRole('button', { name: 'Say it' })).toBeHidden();
  await expect(page.getByLabel('Your message, up to 280 characters')).toBeVisible();
  await page.getByLabel('Your message, up to 280 characters').fill('x'.repeat(300));
  expect(await page.getByLabel('Your message, up to 280 characters').inputValue()).toHaveLength(280);
  await expect(page.getByText('0 characters left')).toBeVisible();
});

test('recording R6: "any time" stores a message for no particular day', async ({ page }) => {
  await page.goto(link(circle.share_token));
  await page.getByRole('button', { name: 'any time' }).click();
  await expect(page.getByRole('heading', { name: 'Any time' })).toBeVisible();
  await page.getByLabel('Your message, up to 280 characters').fill('Whenever you need it: go well.');
  await page.getByLabel('Your first name').fill('Ben');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Sam can open it whenever they like.')).toBeVisible();
  const [note] = await notesOf(circle);
  expect(note.session_id).toBeNull();
});

test('recording R6: with no plan yet, a message can still be left', async ({ page }) => {
  const bare = await seedCircle(await newAthlete(), { athlete_name: 'Sam' });
  await page.goto(link(bare.share_token));
  await expect(page.getByText("Be there for Sam's next training day.")).toBeVisible();
  await page.getByRole('button', { name: 'Leave a message' }).click();
  await expect(page.getByLabel('Your message')).toBeVisible();
});

test('recording R2: no first name, nothing is sent', async ({ page }) => {
  await page.goto(link(circle.share_token));
  await openMessage(page);
  await page.getByLabel('Your message, up to 280 characters').fill('Go well!');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('first name');
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeHidden();
  expect(await notesOf(circle)).toHaveLength(0);
});

test('recording R7: a written message is stored with no audio', async ({ page }) => {
  await page.goto(link(circle.share_token));
  await openMessage(page);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Write a few words first.');
  await page.getByLabel('Your message').fill('  Go well tomorrow, I am cheering from here.  ');
  await page.getByLabel('Your first name').fill('Mum');
  await expect(page.getByText('Only Sam can open it.')).toBeVisible();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  const [note] = await notesOf(circle);
  expect([note.kind, note.body, note.audio_path, note.session_id]).toEqual(['text', 'Go well tomorrow, I am cheering from here.', null, hard.id]);
});

test('recording R3: no contact is asked before sending; after, only once Korda can send email (013)', async ({ page }) => {
  await page.goto(link(circle.share_token));
  await openMessage(page);
  await page.getByLabel('Your message').fill('Hi');
  await page.getByLabel('Your first name').fill('Ben');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await expect(page.getByText(/email|phone/i).filter({ visible: true })).toHaveCount(0);
  await expect(page.locator('#t-email')).toBeHidden();
});

test('recording R9 + R10: the sender sees when it was opened, and can remove it', async ({ page }) => {
  await page.goto(link(circle.share_token));
  await openMessage(page);
  await page.getByLabel('Your message').fill('First');
  await page.getByLabel('Your first name').fill('Anna');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#p-mine')).toContainText('not opened yet');

  const [note] = await notesOf(circle);
  await admin(`/rest/v1/notes?id=eq.${note.id}`, { method: 'PATCH', body: { heard_at: new Date().toISOString() } });
  await page.reload();
  await expect(page.locator('#p-mine')).toContainText('opened');
  await expect(page.locator('#p-mine')).not.toContainText('not opened');
  // The name is remembered for next time.
  await page.getByRole('button', { name: 'any time' }).click();
  await expect(page.getByLabel('Your first name')).toHaveValue('Anna');
  await page.getByRole('button', { name: 'back', exact: true }).click();

  await page.locator('#p-mine').getByRole('button', { name: 'remove' }).click();
  await expect(page.locator('#p-mine')).toBeHidden();
  expect(await notesOf(circle)).toHaveLength(0);
});

test('recording R10: remove right after sending', async ({ page }) => {
  await page.goto(link(circle.share_token));
  await openMessage(page);
  await page.getByLabel('Your message').fill('Oops, wrong person');
  await page.getByLabel('Your first name').fill('Anna');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('button', { name: 'remove my message' }).click();
  await expect(page.getByText('Your message is removed.')).toBeVisible();
  expect(await notesOf(circle)).toHaveLength(0);
});

test('share-links: opening a link is counted, with no name', async ({ page }) => {
  await page.goto(link(circle.share_token));
  await expect(page.getByRole('heading', { name: 'My first 10K' })).toBeVisible();
  await expect.poll(async () => (await admin(`/rest/v1/events?circle_id=eq.${circle.id}&kind=eq.link_opened`)).json.length).toBe(1);
  void rpc;
});
