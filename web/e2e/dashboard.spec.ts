import { test, expect, type Page } from '@playwright/test';

async function submitEnquiry(page: Page, name: string, message: string) {
  await page.goto('/embed');
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email').fill(`e2e-${Date.now()}@example.com`);
  await page.getByLabel('How can we help?').fill(message);
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(page.getByRole('status')).toContainText('Thank you');
}

test('staff can review, edit and approve an AI draft', async ({ page }) => {
  const name = `E2E Patient ${Date.now()}`;
  await submitEnquiry(page, name, 'I would like to book a check-up and cleaning next week.');

  await page.goto('/leads');
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('link', { name })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await page.getByRole('link', { name }).click();
  // Wait for streamed navigation to commit before polling with reloads.
  await expect(page).toHaveURL(/\/leads\/[^/?]+$/);
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();

  const approve = page.getByRole('button', { name: 'Approve and send' });
  await expect(async () => {
    await page.reload();
    await expect(approve).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });

  const edited = `Hi, we have a slot on Saturday at 10am. (${Date.now()})`;
  await page.locator('textarea').first().fill(edited);
  page.once('dialog', (dialog) => dialog.accept());
  await approve.click();

  await expect(page.getByText(edited)).toBeVisible();
  await expect(approve).toBeHidden();
  await expect(page.getByText(/^pending ·/)).toHaveCount(3);
});

test('emergency enquiries raise a red alert on the leads list', async ({ page }) => {
  const name = `E2E Emergency ${Date.now()}`;
  await submitEnquiry(page, name, 'My face is swollen and I have severe pain since last night.');

  await page.goto('/leads');
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('alert').filter({ hasText: /possible emergency/i })).toBeVisible({ timeout: 2000 });
    await expect(page.getByRole('link', { name })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
});

test('the login cookie is httpOnly and hidden from page scripts', async ({ page, context }) => {
  await page.goto('/leads');
  const cookie = (await context.cookies()).find((c) => c.name === 'cp_token');
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe('Lax');
  expect(await page.evaluate(() => document.cookie)).not.toContain('cp_token');
});

test('signed-in staff visiting login from home return to the dashboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Staff login' }).click();
  await expect(page).toHaveURL(/\/leads$/);
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
});


test('staff can view Gmail sync status and the incoming reply review queue', async ({ page }) => {
  await page.goto('/inbox');
  await expect(page.getByRole('heading', { name: 'Email inbox', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Gmail sync status' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Needs manual review' })).toBeVisible();
});


test('home shows View Dashboard in the hero and header to signed-in staff', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.header').getByRole('link', { name: 'View Dashboard', exact: true })).toHaveAttribute('href', '/leads');
  const actions = page.locator('.hero .actions');
  await expect(actions.getByRole('link')).toHaveCount(1);
  await expect(actions.getByRole('link', { name: 'View Dashboard', exact: true })).toHaveAttribute('href', '/leads');
});
