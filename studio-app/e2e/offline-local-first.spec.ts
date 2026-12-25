import { expect, test } from '@playwright/test';

test('offline project save survives reload and retries cloud sync after reconnect', async ({ browser }) => {
  const context = await browser.newContext();
  const cloudProjects = new Map<string, Record<string, unknown>>();

  await context.route('**/api/cloud/assets', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, assets: [] }) });
  });
  await context.route('**/api/cloud/projects', async (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as { project?: Record<string, unknown>; expectedUpdatedAt?: string | null };
      const project = body.project;
      const projectId = project && typeof project.id === 'string' ? project.id : '';
      const current = projectId ? cloudProjects.get(projectId) : undefined;
      if ((current && body.expectedUpdatedAt !== current.updatedAt) || (!current && body.expectedUpdatedAt !== null)) {
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ ok: false, error: 'Cloud project changed in another session.' }),
        });
        return;
      }
      const updatedAt = new Date().toISOString();
      if (projectId) cloudProjects.set(projectId, { ...project, updatedAt });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, updatedAt }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, projects: [...cloudProjects.values()] }),
    });
  });

  try {
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();

    await context.setOffline(true);
    await page.getByRole('button', { name: 'file', exact: true }).click();
    await page.getByRole('button', { name: 'New Project', exact: true }).click();
    const projectName = page.getByRole('textbox', { name: 'Project name' });
    await expect(projectName).toBeVisible();
    await projectName.fill('T4 Offline Retry Fixture');
    await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect(page.getByRole('button', { name: 'Local', exact: true })).toBeVisible();

    // A full reload while offline must hydrate the just-saved local project.
    await page.reload();
    await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('T4 Offline Retry Fixture');
    await expect(page.getByRole('button', { name: 'Local', exact: true })).toBeVisible();
    expect(cloudProjects.size).toBe(0);

    // Reconnect and explicitly dispatch the browser event to exercise the retry path.
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible({ timeout: 15_000 });
    expect([...cloudProjects.values()].some((project) => project.name === 'T4 Offline Retry Fixture')).toBe(true);
  } finally {
    await context.close();
  }
});
