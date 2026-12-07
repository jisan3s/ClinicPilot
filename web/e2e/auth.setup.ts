import { test as setup, expect } from '@playwright/test';

setup('log in once as the owner', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('owner@mintleaf.test');
  await page.getByLabel('Password').fill('Demo1234!');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/leads/);
  await page.context().storageState({ path: 'e2e/.auth/owner.json' });
});