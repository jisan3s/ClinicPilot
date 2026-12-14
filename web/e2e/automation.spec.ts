import { test, expect, type Page } from '@playwright/test';

async function enquire(page: Page, message: string) {
  const unique = Date.now();
  await page.goto('/');
  await page.getByLabel('Your name').fill(`Automation Demo ${unique}`);
  await page.getByLabel('Email').fill(`automation-${unique}@example.com`);
  await page.getByLabel('How can we help?').fill(message);
  const response = page.waitForResponse(r => r.url().endsWith('/api/proxy/leads') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  const { id } = await (await response).json();
  await expect(page.getByRole('status')).toContainText('Thank you');
  await page.goto('/login');
  await page.getByLabel('Email').fill('owner@mintleaf.test');
  await page.getByLabel('Password').fill('Demo1234!');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/leads$/);
  await page.goto(`/leads/${id}`);
}

test('routine question is answered automatically from clinic knowledge', async ({ page }) => {
  await enquire(page, 'How much is teeth whitening?');
  await expect(async () => {
    await page.reload();
    await expect(page.getByText(/Clinic · sent automatically/)).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByText('Thank you for contacting Mintleaf Dental Clinic. In-clinic whitening session. Price: $180. Duration: 60 minutes.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and send' })).toHaveCount(0);
  await expect(page.getByText('None scheduled yet.', { exact: false })).toBeVisible();
});

test('sensitive question stays a draft awaiting approval', async ({ page }) => {
  await enquire(page, 'How much is teeth whitening? I am pregnant and taking medication.');
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('button', { name: 'Approve and send' })).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole('alert').filter({ hasText: 'Staff review required' })).toContainText('Sensitive');
  await expect(page.getByText(/Clinic · sent automatically/)).toHaveCount(0);
});
