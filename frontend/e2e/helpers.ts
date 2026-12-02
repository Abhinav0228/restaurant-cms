import { Page, expect } from '@playwright/test';

/** Each test starts from fresh demo data (the mock API keeps state in localStorage). */
export async function freshDemo(page: Page) {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
}

export async function signIn(page: Page, role: 'Admin' | 'Waiter' | 'Kitchen' | 'Platform') {
  await page.goto('/login');
  await page.getByRole('button', { name: role, exact: true }).click();
  await expect(page).toHaveURL(role === 'Platform' ? /\/platform/ : /\/admin/);
}

export async function guestOrders(page: Page, table: string, items: string[]) {
  await page.goto(`/r/ember-oak/t/${table}`);
  for (const name of items) await page.getByRole('button', { name: `Add ${name}`, exact: true }).click();
  await page.getByRole('button', { name: /View order/ }).click();
  await page.getByRole('button', { name: /Place order/ }).click();
  await expect(page.getByRole('alertdialog')).toContainText(/Order #\d+ is in/);
  await page.getByRole('button', { name: 'Back to the menu' }).click();
}
