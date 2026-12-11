import { expect, test } from '@playwright/test';
import { freshDemo, guestOrders, qrUrl, signIn } from './helpers';

test.beforeEach(async ({ page }) => freshDemo(page));

test('a QR order shows up on its table, goes through the kitchen, and the bill is settled', async ({ page, context }) => {
  // Guest at Table 2 orders from their phone
  await guestOrders(page, 'T2', ['Crispy calamari', 'Kokum cooler']);
  await expect(page.getByRole('region', { name: 'Your orders' })).toContainText('Received');

  // Waiter sees the table flagged on the floor plan, with the order linked to it
  const staff = await context.newPage();
  await signIn(staff, 'Waiter');
  await staff.goto('/admin/floor');
  const table2 = staff.getByRole('button', { name: /^Table 2, Seated, 1 orders need attention/ });
  await expect(table2).toBeVisible();
  await table2.click();

  const sheet = staff.getByRole('dialog', { name: 'Table 2' });
  await expect(sheet).toContainText('Orders at this table');
  await expect(sheet).toContainText('Crispy calamari');
  await expect(sheet.getByRole('button', { name: 'Settle bill' })).toBeDisabled();

  // Move the order through every stage from the table sheet
  for (const step of ['Accept', 'Start cooking', 'Mark ready', 'Mark served']) {
    await sheet.getByRole('button', { name: step }).click();
    await expect(sheet.getByRole('button', { name: step })).toHaveCount(0);
  }

  // The guest's page reflects it (status list polls)
  await page.reload();
  await expect(page.getByRole('region', { name: 'Your orders' })).toContainText('Served');

  // Settle, then clear the table
  await sheet.getByRole('button', { name: 'Settle bill' }).click();
  await expect(sheet.getByLabel('Final bill')).toContainText('Total');
  await sheet.getByRole('button', { name: 'Table cleared' }).click();
  await staff.getByRole('button', { name: 'Close' }).click();
  await expect(staff.getByRole('button', { name: /^Table 2, Free/ })).toBeVisible();
});

test('a guest cannot order sold-out items', async ({ page, context }) => {
  const staff = await context.newPage();
  await signIn(staff, 'Admin');
  await staff.goto('/admin/menu');
  await staff.getByRole('switch', { name: /Mark sold out: Crispy calamari/ }).or(staff.getByLabel(/Mark sold out: Crispy calamari/)).click();
  await expect(staff.getByText('Crispy calamari marked sold out')).toBeVisible();

  await page.goto(qrUrl('ember-oak', 'T4'));
  await expect(page.getByRole('button', { name: 'Add Crispy calamari', exact: true })).toHaveCount(0);
  await expect(page.locator('li', { hasText: 'Crispy calamari' })).toContainText('Sold out');
});

test('required options must be chosen before adding to the order', async ({ page }) => {
  await page.goto(qrUrl('ember-oak', 'T1'));
  await page.getByRole('button', { name: 'Add Flat white', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Flat white' });
  await expect(dialog.getByRole('button', { name: /^Add 1 for/ })).toBeDisabled();
  await dialog.getByLabel('Large').check();
  await expect(dialog.getByRole('button', { name: /^Add 1 for ₹250/ })).toBeEnabled();
  await dialog.getByRole('button', { name: /^Add 1 for/ }).click();
  await expect(page.getByRole('button', { name: /View order, 1 item/ })).toBeVisible();
});

test('a waiter can take a takeaway order that the kitchen then cooks', async ({ page }) => {
  await signIn(page, 'Waiter');
  await page.goto('/admin/orders');
  await page.getByRole('button', { name: 'New takeaway' }).click();
  const sheet = page.getByRole('dialog', { name: 'New takeaway order' });
  await sheet.getByRole('button', { name: 'Add Cold brew tonic' }).click();
  await sheet.getByLabel('Customer name').fill('Ravi');
  await sheet.getByRole('button', { name: /Send 1 item to kitchen/ }).click();
  await expect(page.getByText(/Takeaway #\d+ sent to the kitchen/)).toBeVisible();

  await page.goto('/admin/kitchen');
  const ticket = page.locator('article', { hasText: 'Takeaway' });
  await ticket.getByRole('button', { name: 'Start cooking' }).click();
  await ticket.getByRole('button', { name: 'Ready for pickup' }).click();
  await expect(page.getByText('All caught up')).toBeVisible();
});

test('a guessed table code does not open a table', async ({ page }) => {
  await page.goto('/r/ember-oak/t/T4');
  await expect(page.getByRole('heading', { name: "We couldn't find this table" })).toBeVisible();
});
