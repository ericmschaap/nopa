// Change 013: the pull from sender to athlete. The athlete thanks or replies, the sender sees it
// on their link with a quiet "start a circle", every start carries where it came from, the
// "opened" email is offered only once Korda can send it, and the website takes feedback.
import { expect, test } from '@playwright/test';
import { admin, sql } from './helpers.mjs';
import { ATHLETE_URL, SITE_URL } from './local.mjs';
import { athleteWithCircle, createCircle, refresh } from './ui.mjs';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => { throw e; });
});

async function friendSends(context, link, text = 'Enjoy the long one!') {
  const friend = await context.newPage();
  friend.on('pageerror', (e) => { throw e; });
  await friend.goto(link);
  await friend.locator('#p-any').click();
  await friend.getByLabel('Your message').fill(text);
  await friend.getByLabel('Your first name').fill('Anna');
  await friend.getByRole('button', { name: 'Send', exact: true }).click();
  // If sending fails, say why rather than only "no Thank you".
  await expect(friend.locator('#v-sent, #n-send-oops:not([hidden])').first()).toBeVisible({ timeout: 15_000 });
  await expect(friend.locator('#n-send-oops')).toBeHidden();
  await expect(friend.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  return friend;
}

test('the athlete thanks and replies; the sender sees both, then a quiet "start a circle"', async ({ page, context }) => {
  const { link, circle } = await athleteWithCircle(page, { plan: [[0, 'big', 75]] });
  const friend = await friendSends(context, link);
  // Right after sending: the soft prompt, carrying where it came from. No email offer yet (no sending address).
  const own = new URL(await friend.locator('#t-own').getAttribute('href'));
  expect(own.searchParams.get('from')).toBe('after_sending');
  expect(own.searchParams.get('ref')).toBe(circle.share_token);
  await expect(friend.locator('#t-email')).toBeHidden();
  await expect(friend.locator('#t-feedback')).toHaveAttribute('href', /feedback\/\?from=sender$/);

  await refresh(page);
  await page.getByRole('button', { name: 'Read' }).click();
  await page.getByRole('button', { name: 'Thank Anna' }).click();
  await expect(page.getByRole('button', { name: 'You thanked Anna' })).toBeVisible();
  await page.getByRole('button', { name: 'reply' }).click();
  await page.getByLabel('Reply to Anna').fill('It carried me through the last 5K.');
  await page.getByRole('button', { name: 'Send reply' }).click();
  await expect(page.getByText('You replied: “It carried me through the last 5K.”')).toBeVisible();

  await friend.goto(link);
  await expect(friend.locator('#p-mine')).toContainText('Sam opened it');
  await expect(friend.locator('#p-mine')).toContainText('Sam sent you a heart');
  await expect(friend.locator('#p-mine')).toContainText('Sam wrote back: “It carried me through the last 5K.”');
  await expect(friend.locator('#p-recruit')).toBeVisible();
  expect(new URL(await friend.locator('#p-own').getAttribute('href')).searchParams.get('from')).toBe('opened_on_link');
});

test('a new athlete who came from a sender link: the circle records where it came from', async ({ page, browser }) => {
  const { circle } = await athleteWithCircle(page);
  const fresh = await browser.newContext();
  const anna = await fresh.newPage();
  await anna.goto(`${ATHLETE_URL}/?from=after_sending&ref=${circle.share_token}`);
  await expect.poll(() => anna.url()).not.toContain('from=');          // the address is tidied
  await createCircle(anna, { who: 'Anna', name: 'A first half marathon' });
  await anna.getByRole('button', { name: 'Make my trail' }).click();
  const link = await anna.getByTestId('share-link').innerText();
  const [mine] = (await admin(`/rest/v1/circles?share_token=eq.${new URL(link).searchParams.get('c')}`)).json;
  await expect.poll(async () => (await admin(`/rest/v1/events?circle_id=eq.${mine.id}&kind=eq.circle_source`)).json.length).toBe(1);
  const [ev] = (await admin(`/rest/v1/events?circle_id=eq.${mine.id}&kind=eq.circle_source`)).json;
  expect(ev.source).toBe('after_sending');
  expect(ev.from_circle_id).toBe(circle.id);
  await fresh.close();
});

test('the athlete opening their own link is sent to the app', async ({ page, context }) => {
  const { link, circle } = await athleteWithCircle(page);
  const same = await context.newPage();
  await same.goto(link);
  await expect(same.locator('#p-yours')).toBeHidden();
  // In production the app and the link share a site, so the app's note is visible here.
  await same.evaluate((t) => localStorage.setItem('nopa.mine', JSON.stringify([t])), circle.share_token);
  await same.reload();
  await expect(same.getByText('This is your circle')).toBeVisible();
  await expect(same.locator('#p-open-app')).toHaveAttribute('href', /localhost:8081/);
});

test('"tell me when Sam opens it" appears once Korda can send email, and stop works', async ({ page, context }) => {
  sql("delete from vault.secrets where name in ('korda_resend_key', 'korda_mail_from'); select vault.create_secret('re_test', 'korda_resend_key'); select vault.create_secret('Korda <hello@example.org>', 'korda_mail_from')");
  try {
    const { link, circle } = await athleteWithCircle(page);
    const friend = await friendSends(context, link);
    await expect(friend.getByText('Want to hear when Sam opens it?')).toBeVisible();
    await friend.getByLabel('Want to hear when Sam opens it?').fill('anna@example.org');
    await friend.getByRole('button', { name: 'Tell me' }).click();
    await expect(friend.getByText("We'll email you once, when Sam opens it.")).toBeVisible();
    const [contact] = (await admin('/rest/v1/note_contacts?contact=eq.anna@example.org&order=created_at.desc')).json;
    expect(contact).toBeTruthy();
    await friend.goto(`${link}&stop=${contact.stop_token}`);
    await expect(friend.getByText("Done. You won't get any more emails from Korda.")).toBeVisible();
    expect((await admin('/rest/v1/note_contacts?contact=eq.anna@example.org')).json.length).toBe(0);
    expect(friend.url()).not.toContain('stop=');
    void circle;
  } finally {
    sql("delete from vault.secrets where name in ('korda_resend_key', 'korda_mail_from')");
  }
});

test('the athlete can reply with their voice (web)', async ({ page, context }) => {
  const { link } = await athleteWithCircle(page, { plan: [[0, 'light', 30]] });
  await friendSends(context, link);
  await refresh(page);
  await page.getByRole('button', { name: 'Read' }).click();
  await page.getByRole('button', { name: 'reply' }).click();
  await page.getByRole('button', { name: 'say it instead' }).click();
  await page.getByRole('button', { name: 'Record' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'Send voice reply' }).click();
  await expect(page.getByText('You replied with a voice message.')).toBeVisible();
  const [reply] = (await admin('/rest/v1/note_replies?order=created_at.desc&limit=1')).json;
  expect(reply.kind).toBe('voice');
  expect(reply.duration_ms).toBeGreaterThan(500);
});

test('the website takes feedback and "I\'d use this"', async ({ page }) => {
  await page.goto(`${SITE_URL}/feedback/?from=sender`);
  await expect(page.getByRole('button', { name: 'I sent someone a message' })).toHaveAttribute('aria-pressed', 'true');
  const words = `More languages please ${Date.now()}`;
  await page.getByLabel('Your thoughts').fill(words);
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  const [row] = (await admin(`/rest/v1/feedback?body=eq.${encodeURIComponent(words)}`)).json;
  expect(row.role).toBe('sender');
  await page.locator('[data-idea="in-session"]').click();
  await expect(page.locator('[data-idea="in-session"]')).toHaveText("You'd use this");
  await page.reload();
  await expect(page.locator('[data-idea="in-session"]')).toBeDisabled();
});
