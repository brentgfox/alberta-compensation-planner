import { test, expect } from '@playwright/test';

test('complete local planning workflow and persistent backup', async ({ page }) => {
  const errors: string[] = [];
  const remote: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1:5173') && !r.url().startsWith('data:')) remote.push(r.url()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Total compensation', exact: true })).toBeVisible();
  await expect(page.getByText('Total employer cost', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Compensation forecast' })).toBeVisible();
  const openingCost = await page.locator('.kpi').first().locator('strong').innerText();
  await page.getByLabel('Active scenario', { exact: true }).selectOption('pressure');
  await expect(page.locator('.kpi').first().locator('strong')).not.toHaveText(openingCost);
  await page.getByRole('button', { name: 'Save model', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved locally');
  await page.reload();
  await expect(page.getByRole('status')).toContainText('Loaded browser save');

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Workforce', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Policy analyst', exact: true }).click();
  await page.getByLabel('Annual full-time salary (CAD)', { exact: true }).fill('90000');
  await page.getByLabel('Annual full-time salary (CAD)', { exact: true }).press('Tab');
  await page.getByRole('button', { name: 'Apply cohort', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Policy analyst' })).toContainText('$90,000');

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: /Scenarios/ }).click();
  await page.getByRole('button', { name: 'Clone Baseline', exact: true }).click();
  await page.getByLabel('Scenario name', { exact: true }).fill('Demo alternative');
  await page.getByLabel('Scenario name', { exact: true }).press('Tab');
  await page.getByRole('button', { name: 'Apply scenario', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Demo alternative', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Run sensitivity', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Which assumptions matter most?', exact: true })).toBeVisible();
  await expect(page.locator('.sensitivity-results')).toContainText('Scenario base');

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Market benchmarks', exact: true }).click();
  await expect(page.getByText('These salary ranges are illustrative', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Edit benchmark for Policy analyst', exact: true }).click();
  await page.getByLabel('Market midpoint (CAD)', { exact: true }).fill('95000');
  await page.getByLabel('Market midpoint (CAD)', { exact: true }).press('Tab');
  await page.getByRole('button', { name: 'Apply benchmark', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Policy analyst' })).toContainText('$95,000');

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Data & methodology', exact: true }).click();
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup', exact: true }).click();
  const backup = await downloaded;
  expect(backup.suggestedFilename()).toBe('alberta-compensation-backup.json');
  const backupPath = await backup.path();
  expect(backupPath).toBeTruthy();
  await page.getByLabel('Restore JSON backup', { exact: true }).setInputFiles(backupPath!);
  await expect(page.getByRole('button', { name: 'Confirm restore', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm restore', exact: true }).click();
  await page.getByLabel('Import workforce CSV', { exact: true }).setInputFiles({ name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('role,salary\nBad,not-number') });
  await expect(page.getByRole('alert')).toContainText('CSV headers must match');
  expect(errors).toEqual([]);
  expect(remote).toEqual([]);
});

test('mobile navigation and chart alternatives are accessible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Total compensation', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Scenarios', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Scenario analysis', exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Overview', exact: true }).click();
  await page.getByText('View workforce data table', { exact: true }).click();
  await expect(page.getByRole('table', { name: 'Monthly workforce trajectory' })).toBeVisible();
});
