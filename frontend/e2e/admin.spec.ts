import { expect, test } from '@playwright/test';
import { freshDemo, qrUrl, signIn } from './helpers';

test.beforeEach(async ({ page }) => freshDemo(page));

test('admin adds a menu item with an option group and it appears on the guest menu', async ({ page }) => {
  await signIn(page, 'Admin');
  await page.goto('/admin/menu');
  await page.getByRole('button', { name: 'Add item' }).click();

  const editor = page.getByRole('dialog', { name: 'New item' });
  await editor.getByLabel('Name').fill('Truffle fries');
  await editor.getByLabel('Description').fill('Hand-cut, parmesan, truffle salt');
  await editor.getByLabel('Section').selectOption({ label: 'Small plates' });
  await editor.getByLabel(/Price/).fill('290');
  await editor.getByText('Vegetarian', { exact: true }).click();
  await editor.getByRole('button', { name: 'Option group' }).click();
  await editor.getByLabel('Group name').fill('Dip');
  await editor.getByLabel('Option name').fill('Garlic aioli');
  await editor.getByRole('button', { name: 'Add item' }).click();
  await expect(page.getByText('Truffle fries added to the menu')).toBeVisible();

  await page.goto('/r/ember-oak/menu');
  await expect(page.getByText('Truffle fries')).toBeVisible();
  await expect(page.getByText('Hand-cut, parmesan, truffle salt')).toBeVisible();
});

test('kitchen staff only see the kitchen and orders', async ({ page }) => {
  await signIn(page, 'Kitchen');
  await expect(page).toHaveURL(/\/admin\/kitchen/);
  await page.goto('/admin/settings');
  await expect(page).toHaveURL(/\/admin\/kitchen/);
});

test('signed-out visitors are sent to sign in', async ({ page }) => {
  await page.goto('/admin/floor');
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Ffloor/);
});

test('a guest requests a booking and staff confirm it', async ({ page }) => {
  await page.goto('/r/ember-oak/reserve');
  await page.getByRole('button', { name: '4', exact: true }).click();
  await page.getByRole('button', { name: '20:30' }).click();
  await page.getByLabel('Name').fill('Kavya Menon');
  await page.getByLabel('Phone').fill('+91 98450 77665');
  await page.getByRole('button', { name: 'Request a table for 4' }).click();
  await expect(page.getByRole('heading', { name: 'Request sent' })).toBeVisible();

  await signIn(page, 'Waiter');
  await page.goto('/admin/reservations');
  await page.getByRole('button', { name: 'Next day' }).click();
  const row = page.locator('li', { hasText: 'Kavya Menon' });
  await expect(row).toContainText('Waiting for reply');
  await row.getByRole('button', { name: 'Confirm' }).click();
  await expect(row).toContainText('Confirmed');
});

test('table QR codes are generated for every table', async ({ page }) => {
  await signIn(page, 'Admin');
  await page.goto('/admin/settings');
  await page.getByRole('tab', { name: /Tables/ }).click();
  await expect(page.getByAltText('QR code for Table 1')).toBeVisible();
  // The printed URL carries the table's secret QR key, not its guessable code.
  await expect(page.getByRole('link', { name: new RegExp(`${qrUrl('ember-oak', 'T1')}$`) })).toBeVisible();
});
