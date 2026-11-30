// Capability scenarios for `streak` as people see it: weeks side by side, on both sides.
// Since change 012 a week counts when the athlete opened a message in it.
import { expect, test } from '@playwright/test';
import { sendNote, sendText, setOpened } from './helpers.mjs';
import { athleteWithCorner, refresh } from './ui.mjs';

const WEEK = 7 * 24 * 3600e3;
const weeksAgo = (n) => new Date(Date.now() - n * WEEK).toISOString();
const plan = [[0, 'hard', 45]];
const openedAt = async (corner, name, at) => setOpened(await sendNote(corner, name), at);

test('R4: a friend sees the weeks side by side; the athlete opening a message keeps this week', async ({ page, context }) => {
  const { link, corner } = await athleteWithCorner(page, { plan });
  await openedAt(corner, 'Anna', weeksAgo(3));
  await openedAt(corner, 'Ben', weeksAgo(2));
  await openedAt(corner, 'Anna', weeksAgo(1));

  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.locator('#together-head')).toHaveText('3 weeks side by side');
  await expect(friend.locator('#together-sub')).toHaveText('Every week for 3 weeks, Sam has opened a message from someone in the circle. This week is still open. Will it be you?');
  await expect(friend.locator('.weeks i')).toHaveCount(4);
  await expect(friend.locator('.weeks i.on')).toHaveCount(3);

  // Sending alone does not count; the athlete opening it does.
  await sendText(corner, 'Chloé', 'For today');
  await friend.reload();
  await expect(friend.locator('#together-head')).toHaveText('3 weeks side by side');
  await refresh(page);
  await page.getByRole('button', { name: 'Read' }).click();
  await expect(page.getByText('For today')).toBeVisible();
  await expect.poll(async () => { await friend.reload(); return friend.locator('#together-head').innerText(); }).toBe('4 weeks side by side');
  await refresh(page);
  await expect(page.getByTestId('together-head')).toHaveText('4 weeks side by side');
  await expect(page.getByTestId('together-sub')).toHaveText('Every week for 4 weeks you have opened a message from your circle.');
});

test('R2 + R4: no one yet, and a lapsed streak, read as an invitation', async ({ page, context }) => {
  const { link, corner } = await athleteWithCorner(page, { plan });
  await expect(page.getByTestId('together-head')).toHaveText('No one yet');
  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.locator('#together-head')).toHaveText('Be the first one there');
  await expect(friend.locator('#together-sub')).toHaveText('One message from you and Sam is not doing this alone.');
  await openedAt(corner, 'Anna', weeksAgo(2)); // lapsed: nothing opened last week
  await friend.reload();
  await expect(friend.locator('#together-head')).toHaveText('Be the first one there');
});

test('R3: one streak for everyone, no per-person counts on either side', async ({ page, context }) => {
  const { link, corner } = await athleteWithCorner(page, { plan });
  await openedAt(corner, 'Anna', weeksAgo(1));
  await openedAt(corner, 'Anna', new Date().toISOString());
  await openedAt(corner, 'Ben', new Date().toISOString());
  await refresh(page);
  await expect(page.getByTestId('together')).toHaveCount(1);
  await expect(page.getByTestId('together-head')).toHaveText('2 weeks side by side');
  await expect(page.getByTestId('together')).not.toContainText(/Anna|Ben/);
  const friend = await context.newPage();
  await friend.goto(link);
  await expect(friend.locator('#together-head')).toHaveText('2 weeks side by side');
  await expect(friend.locator('main')).not.toContainText(/Anna|Ben/);
});
