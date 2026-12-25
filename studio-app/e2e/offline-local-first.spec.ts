import { expect, test } from '@playwright/test';

test('offline project save survives reload and retries cloud sync after reconnect', async ({ browser }) => {
  const context = await browser.newContext();
  const cloudProjects = new Map<string, Record<string, unknown>>();
  let simulatedOffline = false;

  await context.route('**/api/cloud/assets', async (route) => {
    if (simulatedOffline) return route.abort('internetdisconnected');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, assets: [] }) });
  });
  await context.route('**/api/cloud/projects', async (route) => {
    if (simulatedOffline) return route.abort('internetdisconnected');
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

    simulatedOffline = true;
    await context.setOffline(true);
    await page.getByRole('button', { name: 'file', exact: true }).click();
    await page.getByRole('button', { name: 'New Project', exact: true }).click();
    const projectName = page.getByRole('textbox', { name: 'Project name' });
    await expect(projectName).toBeVisible();
    await projectName.fill('T4 Offline Retry Fixture');
    await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect(page.getByRole('button', { name: 'Local', exact: true })).toBeVisible();

    // Restore access to the locally hosted app shell while keeping cloud API calls unavailable.
    // This verifies reload hydration independently of the remote service.
    await context.setOffline(false);
    await page.reload();
    await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue('T4 Offline Retry Fixture');
    await expect(page.getByRole('button', { name: 'Local', exact: true })).toBeVisible();
    expect(cloudProjects.size).toBe(0);

    // Reconnect and explicitly dispatch the browser event to exercise the retry path.
    simulatedOffline = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible({ timeout: 15_000 });
    expect([...cloudProjects.values()].some((project) => project.name === 'T4 Offline Retry Fixture')).toBe(true);
  } finally {
    await context.close();
  }
});


test('a stale browser cannot overwrite a newer cloud project and keeps its local draft', async ({ browser }) => {
  const cloudProjects = new Map<string, Record<string, unknown>>();
  let revisionCounter = 0;

  const installCloudRoutes = async (context: Awaited<ReturnType<typeof browser.newContext>>) => {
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
            body: JSON.stringify({
              ok: false,
              code: 'PROJECT_REVISION_CONFLICT',
              error: 'Cloud project changed in another session. Your local copy is preserved; the newer cloud copy was not overwritten.',
            }),
          });
          return;
        }
        const updatedAt = new Date(Date.now() + (++revisionCounter * 1000)).toISOString();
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
  };

  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  try {
    await installCloudRoutes(contextA);
    await installCloudRoutes(contextB);
    const pageA = await contextA.newPage();
    await pageA.goto('/');
    await expect(pageA.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await pageA.getByRole('button', { name: 'file', exact: true }).click();
    await pageA.getByRole('button', { name: 'New Project', exact: true }).click();
    const nameA = pageA.getByRole('textbox', { name: 'Project name' });
    await expect(nameA).toBeVisible();
    await nameA.fill('T4 Conflict Fixture');
    await pageA.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect.poll(() => cloudProjects.size).toBe(1);
    const projectId = String([...cloudProjects.values()][0].id);

    const pageB = await contextB.newPage();
    await pageB.goto('/');
    await expect(pageB.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await pageB.getByTitle('Projects Manager').click();
    const projectRow = pageB.getByText('T4 Conflict Fixture', { exact: true }).locator('xpath=../..');
    await expect(projectRow).toBeVisible();
    await projectRow.getByRole('button', { name: 'Open', exact: true }).click();
    const nameB = pageB.getByRole('textbox', { name: 'Project name' });
    await expect(nameB).toHaveValue('T4 Conflict Fixture');

    await nameA.fill('T4 Conflict Fixture — Browser A');
    await pageA.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect.poll(() => cloudProjects.get(projectId)?.name).toBe('T4 Conflict Fixture — Browser A');
    const acceptedCloudRevision = cloudProjects.get(projectId)?.updatedAt;

    await nameB.fill('T4 Conflict Fixture — Browser B');
    await pageB.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect(pageB.getByRole('button', { name: 'Local', exact: true })).toBeVisible();
    await expect(pageB.getByText(/Cloud project changed in another session/i)).toBeVisible();
    expect(cloudProjects.get(projectId)?.name).toBe('T4 Conflict Fixture — Browser A');
    expect(cloudProjects.get(projectId)?.updatedAt).toBe(acceptedCloudRevision);

    // Reload must preserve Browser B's local draft rather than replacing it with Browser A's cloud version.
    await pageB.reload();
    await expect(pageB.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await expect(pageB.getByRole('textbox', { name: 'Project name' })).toHaveValue('T4 Conflict Fixture — Browser B');
    await expect(pageB.getByRole('button', { name: 'Local', exact: true })).toBeVisible();
    expect(cloudProjects.get(projectId)?.name).toBe('T4 Conflict Fixture — Browser A');
  } finally {
    await contextA.close();
    await contextB.close();
  }
});


test('offline project deletion is tombstoned and cannot be resurrected on reload', async ({ browser }) => {
  const context = await browser.newContext();
  const cloudProjects = new Map<string, Record<string, unknown>>();
  let simulatedOffline = false;
  let cloudDeleteCount = 0;

  await context.route('**/api/cloud/assets', async (route) => {
    if (simulatedOffline) return route.abort('internetdisconnected');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, assets: [] }) });
  });
  await context.route('**/api/cloud/projects', async (route) => {
    if (simulatedOffline) return route.abort('internetdisconnected');
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as { project?: Record<string, unknown>; expectedUpdatedAt?: string | null };
      const project = body.project;
      const projectId = project && typeof project.id === 'string' ? project.id : '';
      const current = projectId ? cloudProjects.get(projectId) : undefined;
      if ((current && body.expectedUpdatedAt !== current.updatedAt) || (!current && body.expectedUpdatedAt !== null)) {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Cloud project changed in another session.' }) });
      }
      const updatedAt = new Date().toISOString();
      if (projectId) cloudProjects.set(projectId, { ...project, updatedAt });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, updatedAt }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, projects: [...cloudProjects.values()] }) });
  });
  await context.route('**/api/cloud/projects/*', async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback();
    if (simulatedOffline) return route.abort('internetdisconnected');
    cloudDeleteCount += 1;
    const projectId = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() || '');
    const deleted = cloudProjects.delete(projectId);
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, deleted }) });
  });

  try {
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'file', exact: true }).click();
    await page.getByRole('button', { name: 'New Project', exact: true }).click();
    await page.getByRole('textbox', { name: 'Project name' }).fill('T4 Offline Delete Fixture');
    await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect.poll(() => cloudProjects.size).toBe(1);

    await page.getByTitle('Projects Manager').click();
    const row = page.getByText('T4 Offline Delete Fixture', { exact: true }).locator('xpath=../..');
    await expect(row).toBeVisible();
    simulatedOffline = true;
    await row.getByTitle('Delete project').click();
    await expect(page.getByText('T4 Offline Delete Fixture', { exact: true })).toHaveCount(0);
    expect(cloudProjects.size).toBe(1);

    await page.reload();
    await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await page.getByTitle('Projects Manager').click();
    await expect(page.getByText('T4 Offline Delete Fixture', { exact: true })).toHaveCount(0);
    expect(cloudProjects.size).toBe(1);

    simulatedOffline = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => cloudProjects.size).toBe(0, { timeout: 15_000 });
    expect(cloudDeleteCount).toBe(1);
    await page.reload();
    await page.getByTitle('Projects Manager').click();
    await expect(page.getByText('T4 Offline Delete Fixture', { exact: true })).toHaveCount(0);
  } finally {
    await context.close();
  }
});
