import { expect, test } from '@playwright/test';
import { demoQrKey } from '../src/app/core/mock/demo-keys';
import { freshDemo, qrUrl, signIn } from './helpers';

test.beforeEach(async ({ page }) => freshDemo(page));

test('platform admin onboards a restaurant whose owner can sign in to their own portal', async ({ page }) => {
  await signIn(page, 'Platform');
  await expect(page.getByRole('heading', { name: 'Restaurants' })).toBeVisible();
  await expect(page.getByText('Ember & Oak', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Add restaurant' }).click();
  const form = page.getByRole('dialog', { name: 'Add restaurant' });
  await form.getByLabel('Name', { exact: true }).fill('Green Leaf Kitchen');
  await expect(form.getByLabel('Web address')).toHaveValue('green-leaf-kitchen');
  await form.getByLabel('Full name').fill('Ana Costa');
  await form.getByLabel('Email').fill('ana@greenleaf.test');
  await form.getByLabel('Temporary password').fill('welcome-123');
  await form.getByRole('button', { name: 'Create restaurant' }).click();
  await expect(page.getByText('/r/green-leaf-kitchen')).toBeVisible();

  // The new owner lands in their own restaurant, with the sample menu and nothing from Ember & Oak's orders.
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill('ana@greenleaf.test');
  await page.getByLabel('Password').fill('welcome-123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText('Green Leaf Kitchen').filter({ visible: true }).first()).toBeVisible();
});

test('each restaurant has its own guest site, and unknown addresses say so', async ({ page }) => {
  await page.goto('/r/blue-door');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Blue Door Café');
  await page.goto('/r/ember-oak/menu');
  await expect(page.getByRole('link', { name: 'Ember & Oak' })).toBeVisible();
  await page.goto('/r/no-such-place');
  await expect(page.getByRole('heading', { name: "We couldn't find this restaurant" })).toBeVisible();
});

test('old QR links without a restaurant still work', async ({ page }) => {
  const key = demoQrKey('ember-oak', 'T4');
  await page.goto(`/t/${key}`);
  await expect(page).toHaveURL(new RegExp(`/r/ember-oak/t/${key}$`));
});

test('a QR order shows up only on its own restaurant\'s floor', async ({ page }) => {
  await page.goto(qrUrl('blue-door', 'T2'));
  await page.getByRole('button', { name: /^Add / }).first().click();
  await page.getByRole('button', { name: /View order/ }).click();
  await page.getByRole('button', { name: /Place order/ }).click();
  await expect(page.getByRole('alertdialog')).toContainText(/Order #1001 is in/);

  await signIn(page, 'Admin'); // Ember & Oak
  await page.goto('/admin/floor');
  const table2 = page.getByRole('button', { name: /^Table 2,/ });
  await expect(table2).toBeVisible();
  await expect(table2).not.toHaveAccessibleName(/need attention/);
});
