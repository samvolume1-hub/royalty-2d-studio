import { expect, test } from '@playwright/test';

test('Studio boots, navigates its workspaces, and keeps the timeline available', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();

  for (const workspace of ['Character', 'Rig', 'Animate', 'Scene', 'Audio', 'Assets', 'Export']) {
    await page.locator('header nav').getByRole('button', { name: workspace, exact: true }).click();
  }

  await expect(page.getByRole('button', { name: 'Timeline', exact: true })).toBeVisible();
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('user can create, name, save, reopen the project manager, and export project JSON', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('button', { name: 'file', exact: true }).click();
  await page.getByRole('button', { name: 'New Project', exact: true }).click();

  const projectName = page.getByRole('textbox', { name: 'Project name' });
  await expect(projectName).toBeVisible();
  await projectName.fill('T1 Browser Verification Project');

  await page.getByTitle('Save to this device and the shared cloud workspace').click();
  await page.getByTitle('Projects Manager').click();
  await expect(page.getByText('Shared Cloud Projects', { exact: true })).toBeVisible();

  await page.getByRole('heading', { name: 'Shared Cloud Projects' }).locator('xpath=../..').getByRole('button').click();
  await page.getByRole('button', { name: 'file', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Project JSON', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.json$/i);
});

test('drawing tool creates editable vector geometry through real pointer input', async ({ page }) => {
  await page.goto('/');
  await page.getByTitle('Vector Rectangle').click();

  const stage = page.locator('.checker-bg svg').first();
  await expect(stage).toBeVisible();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();
  const before = await stage.locator('path, rect, ellipse, polygon').count();

  const x = bounds!.x + Math.min(140, bounds!.width * 0.25);
  const y = bounds!.y + Math.min(120, bounds!.height * 0.25);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y + 70, { steps: 6 });
  await page.mouse.up();

  await expect.poll(() => stage.locator('path, rect, ellipse, polygon').count()).toBeGreaterThan(before);
});
