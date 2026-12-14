import { test, expect } from '@playwright/test';

test('logged-out visitors are sent to the login page', async ({ page }) => {
  await page.goto('/leads');
  await expect(page).toHaveURL(/\/login/);
});

test('a wrong password shows an error and stays on the login page', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('owner@mintleaf.test');
  await page.getByLabel('Password').fill('definitely-wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Invalid email or password' })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test('the proxy refuses auth routes and unauthenticated data requests', async ({ request }) => {
  expect((await request.get('/api/proxy/auth/login')).status()).toBe(403);
  expect((await request.get('/api/proxy/leads')).status()).toBe(401);
});

test('an invalid session cookie still allows signing in', async ({ page, context }) => {
  await context.addCookies([{ name: 'cp_token', value: 'invalid-demo-session', url: 'http://localhost:3000' }]);
  await page.goto('/login');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});


test('the inbox remains private to authenticated clinic staff', async ({ page, request }) => {
  await page.goto('/inbox');
  await expect(page).toHaveURL(/\/login$/);
  expect((await request.get('/api/proxy/inbox')).status()).toBe(401);
});


test('home shows Login in the hero and header to logged-out visitors', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.header').getByRole('link', { name: 'Login', exact: true })).toHaveAttribute('href', '/login');
  const actions = page.locator('.hero .actions');
  await expect(actions.getByRole('link')).toHaveCount(1);
  await expect(actions.getByRole('link', { name: 'Login', exact: true })).toHaveAttribute('href', '/login');
});
