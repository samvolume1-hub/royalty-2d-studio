import { expect, test } from '@playwright/test';

async function readLocalProjectName(page: import('@playwright/test').Page, projectId: string): Promise<string | null> {
  return page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open local Studio database.'));
    });
    try {
      return await new Promise<string | null>((resolve, reject) => {
        const transaction = db.transaction('projects', 'readonly');
        const request = transaction.objectStore('projects').get(id);
        request.onsuccess = () => resolve(typeof request.result?.name === 'string' ? request.result.name : null);
        request.onerror = () => reject(request.error || new Error('Unable to read local Studio project.'));
      });
    } finally {
      db.close();
    }
  }, projectId);
}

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


test('a stale tab in the same browser cannot reuse another tab latest cloud revision', async ({ browser }) => {
  const context = await browser.newContext();
  const cloudProjects = new Map<string, Record<string, unknown>>();
  let revisionCounter = 0;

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
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: false,
            code: 'PROJECT_REVISION_CONFLICT',
            error: 'Cloud project changed in another session. Your local copy is preserved; the newer cloud copy was not overwritten.',
          }),
        });
      }
      const updatedAt = new Date(Date.now() + (++revisionCounter * 1000)).toISOString();
      if (projectId) cloudProjects.set(projectId, { ...project, updatedAt });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, updatedAt }) });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, projects: [...cloudProjects.values()] }),
    });
  });

  try {
    const pageA = await context.newPage();
    await pageA.goto('/');
    await expect(pageA.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await pageA.getByRole('button', { name: 'file', exact: true }).click();
    await pageA.getByRole('button', { name: 'New Project', exact: true }).click();
    const nameA = pageA.getByRole('textbox', { name: 'Project name' });
    await nameA.fill('T4 Same-Origin Tab Fixture');
    await pageA.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect.poll(() => cloudProjects.size).toBe(1);
    const projectId = String([...cloudProjects.values()][0].id);

    const pageB = await context.newPage();
    await pageB.goto('/');
    await expect(pageB.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await pageB.getByTitle('Projects Manager').click();
    const rowB = pageB.getByText('T4 Same-Origin Tab Fixture', { exact: true }).locator('xpath=../..');
    await expect(rowB).toBeVisible();
    await rowB.getByRole('button', { name: 'Open', exact: true }).click();
    const nameB = pageB.getByRole('textbox', { name: 'Project name' });
    await expect(nameB).toHaveValue('T4 Same-Origin Tab Fixture');

    await nameA.fill('T4 Same-Origin Tab Fixture — Tab A');
    await pageA.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect.poll(() => cloudProjects.get(projectId)?.name).toBe('T4 Same-Origin Tab Fixture — Tab A');
    const acceptedRevision = cloudProjects.get(projectId)?.updatedAt;

    await nameB.fill('T4 Same-Origin Tab Fixture — Tab B');
    await pageB.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect(pageB.getByRole('button', { name: 'Local', exact: true })).toBeVisible();
    await expect(pageB.getByText(/Cloud project changed in another session/i)).toBeVisible();
    expect(cloudProjects.get(projectId)?.name).toBe('T4 Same-Origin Tab Fixture — Tab A');
    expect(cloudProjects.get(projectId)?.updatedAt).toBe(acceptedRevision);
  } finally {
    await context.close();
  }
});

test('manual save waits for in-flight autosave and publishes the newest local snapshot', async ({ browser }) => {
  const context = await browser.newContext();
  const cloudProjects = new Map<string, Record<string, unknown>>();
  const saveAttempts: Array<{
    name: string;
    expectedUpdatedAt: string | null | undefined;
    status?: number;
    updatedAt?: string;
  }> = [];
  const versionPosts: Array<{ project?: Record<string, unknown>; note?: string }> = [];
  let revisionCounter = 0;
  let holdNextUpdate = false;
  let firstUpdateHeld = false;
  let releaseFirstUpdate!: () => void;
  const firstUpdateGate = new Promise<void>((resolve) => { releaseFirstUpdate = resolve; });

  await context.route('**/api/cloud/projects', async (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as {
        project?: Record<string, unknown>;
        expectedUpdatedAt?: string | null;
      };
      const project = body.project;
      const projectId = project && typeof project.id === 'string' ? project.id : '';
      const name = typeof project?.name === 'string' ? project.name : '';
      const attempt: {
        name: string;
        expectedUpdatedAt: string | null | undefined;
        status?: number;
        updatedAt?: string;
      } = { name, expectedUpdatedAt: body.expectedUpdatedAt };
      saveAttempts.push(attempt);

      if (holdNextUpdate && !firstUpdateHeld) {
        firstUpdateHeld = true;
        await firstUpdateGate;
      }

      const current = projectId ? cloudProjects.get(projectId) : undefined;
      if ((current && body.expectedUpdatedAt !== current.updatedAt) || (!current && body.expectedUpdatedAt !== null)) {
        attempt.status = 409;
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
      attempt.status = 200;
      attempt.updatedAt = updatedAt;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, updatedAt }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, projects: [...cloudProjects.values()] }),
    });
  });

  await context.route('**/api/cloud/projects/*/versions', async (route) => {
    const body = route.request().postDataJSON() as { project?: Record<string, unknown>; note?: string };
    versionPosts.push(body);
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        version: { id: `version-${versionPosts.length}`, version_number: versionPosts.length, created_at: new Date().toISOString() },
      }),
    });
  });

  try {
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'file', exact: true }).click();
    await page.getByRole('button', { name: 'New Project', exact: true }).click();
    const nameInput = page.getByRole('textbox', { name: 'Project name' });
    await nameInput.fill('T4 Save Race Fixture');
    await page.getByTitle('Save to this device and the shared cloud workspace').click();
    await expect.poll(() => cloudProjects.size).toBe(1);
    await expect.poll(() => versionPosts.length).toBe(1);
    const projectId = String([...cloudProjects.values()][0].id);

    holdNextUpdate = true;
    await nameInput.fill('T4 Autosave Snapshot');
    await expect.poll(() => firstUpdateHeld, { timeout: 20_000 }).toBe(true);

    // Change the editor after autosave has entered the network, then invoke Manual Save.
    await nameInput.fill('T4 Manual Save Snapshot');
    await page.getByTitle('Save to this device and the shared cloud workspace').click();
    await expect.poll(() => readLocalProjectName(page, projectId), { timeout: 15_000 })
      .toBe('T4 Manual Save Snapshot');
    expect(saveAttempts, 'manual save must wait behind the in-flight autosave lock after its local write').toHaveLength(2);

    releaseFirstUpdate();
    await expect.poll(() => saveAttempts.length, { timeout: 15_000 }).toBe(3);
    await expect.poll(() => versionPosts.length, { timeout: 15_000 }).toBe(2);

    expect(saveAttempts[1].name).toBe('T4 Autosave Snapshot');
    expect(saveAttempts[1].status).toBe(200);
    expect(saveAttempts[2].name).toBe('T4 Manual Save Snapshot');
    expect(saveAttempts[2].status).toBe(200);
    expect(saveAttempts[2].expectedUpdatedAt).toBe(saveAttempts[1].updatedAt);
    expect(versionPosts[1].project?.name).toBe('T4 Manual Save Snapshot');
    expect(cloudProjects.get(projectId)?.name).toBe('T4 Manual Save Snapshot');
  } finally {
    releaseFirstUpdate();
    await context.close();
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
    await expect.poll(() => cloudProjects.size, { timeout: 15_000 }).toBe(0);
    expect(cloudDeleteCount).toBe(1);
    await page.reload();
    await page.getByTitle('Projects Manager').click();
    await expect(page.getByText('T4 Offline Delete Fixture', { exact: true })).toHaveCount(0);
  } finally {
    await context.close();
  }
});


test('offline imported audio bytes survive reload and upload on reconnect', async ({ browser }) => {
  const context = await browser.newContext();
  const cloudProjects = new Map<string, Record<string, any>>();
  let simulatedOffline = false;
  let mediaUploadCount = 0;
  let revisionCounter = 0;
  const cloudSaveAttempts: Array<{ expectedUpdatedAt?: string | null; projectUpdatedAt?: string; media?: unknown }> = [];

  await context.route('**/api/cloud/assets', async (route) => {
    if (simulatedOffline) return route.abort('internetdisconnected');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, assets: [] }) });
  });
  await context.route('**/api/cloud/projects', async (route) => {
    if (simulatedOffline) return route.abort('internetdisconnected');
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as { project?: Record<string, any>; expectedUpdatedAt?: string | null };
      const project = body.project;
      const projectId = project && typeof project.id === 'string' ? project.id : '';
      cloudSaveAttempts.push({ expectedUpdatedAt: body.expectedUpdatedAt, projectUpdatedAt: project?.updatedAt, media: project?.mediaItems });
      const current = projectId ? cloudProjects.get(projectId) : undefined;
      if ((current && body.expectedUpdatedAt !== current.updatedAt) || (!current && body.expectedUpdatedAt !== null)) {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Cloud project changed in another session.' }) });
      }
      const updatedAt = new Date(Date.now() + (++revisionCounter * 1000)).toISOString();
      if (projectId) cloudProjects.set(projectId, { ...project, updatedAt });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, updatedAt }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, projects: [...cloudProjects.values()] }) });
  });
  await context.route('**/api/cloud/assets/presign', async (route) => {
    if (simulatedOffline) return route.abort('internetdisconnected');
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, asset: { id: 't4-offline-audio-asset', file_name: 't4-offline-audio.wav', bucket_name: 'audio-assets' }, url: 'http://127.0.0.1/t4-offline-media-upload', headers: {} }),
    });
  });
  await context.route('**/t4-offline-media-upload', async (route) => {
    if (route.request().method() === 'PUT') {
      mediaUploadCount += 1;
      return route.fulfill({ status: 200, body: '' });
    }
    return route.fallback();
  });

  const wavBytes = Buffer.alloc(44 + 800 * 2);
  wavBytes.write('RIFF', 0);
  wavBytes.writeUInt32LE(wavBytes.length - 8, 4);
  wavBytes.write('WAVE', 8);
  wavBytes.write('fmt ', 12);
  wavBytes.writeUInt32LE(16, 16);
  wavBytes.writeUInt16LE(1, 20);
  wavBytes.writeUInt16LE(1, 22);
  wavBytes.writeUInt32LE(8000, 24);
  wavBytes.writeUInt32LE(16000, 28);
  wavBytes.writeUInt16LE(2, 32);
  wavBytes.writeUInt16LE(16, 34);
  wavBytes.write('data', 36);
  wavBytes.writeUInt32LE(800 * 2, 40);
  for (let i = 0; i < 800; i++) wavBytes.writeInt16LE(Math.round(Math.sin((i / 800) * Math.PI * 2 * 220) * 12000), 44 + i * 2);

  try {
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'file', exact: true }).click();
    await page.getByRole('button', { name: 'New Project', exact: true }).click();
    await page.getByRole('textbox', { name: 'Project name' }).fill('T4 Offline Media Fixture');
    await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').click();
    await expect.poll(() => cloudProjects.size).toBe(1);
    const projectId = String([...cloudProjects.values()][0].id);

    simulatedOffline = true;
    await page.locator('input[type="file"]').setInputFiles({
      name: 't4-offline-audio.wav',
      mimeType: 'audio/wav',
      buffer: wavBytes,
    });

    await expect.poll(async () => page.evaluate(async (id) => {
      return await new Promise<number>((resolve, reject) => {
        const request = indexedDB.open('Royalty2DStudioDB');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('projects', 'readonly');
          const get = tx.objectStore('projects').get(id);
          get.onsuccess = () => { resolve(get.result?.mediaItems?.length || 0); db.close(); };
          get.onerror = () => reject(get.error);
        };
      });
    }, projectId)).toBe(1);

    const localBlobSize = await page.evaluate(async () => await new Promise<number>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioOfflineMedia');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('media', 'readonly');
        const get = tx.objectStore('media').getAll();
        get.onsuccess = () => { const blob = get.result[0]?.blob; resolve(blob?.size || 0); db.close(); };
        get.onerror = () => reject(get.error);
      };
    }));
    expect(localBlobSize).toBe(wavBytes.length);
    expect(mediaUploadCount).toBe(0);

    await page.reload();
    await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible();
    const restoredBlobSize = await page.evaluate(async () => await new Promise<number>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioOfflineMedia');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('media', 'readonly');
        const get = tx.objectStore('media').getAll();
        get.onsuccess = () => { const blob = get.result[0]?.blob; resolve(blob?.size || 0); db.close(); };
        get.onerror = () => reject(get.error);
      };
    }));
    expect(restoredBlobSize).toBe(wavBytes.length);

    simulatedOffline = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => mediaUploadCount, { timeout: 15_000 }).toBe(1);
    await expect.poll(
      () => cloudProjects.get(projectId)?.mediaItems?.[0]?.cloudAssetId,
      { message: `cloud media reference should persist; save attempts: ${JSON.stringify(cloudSaveAttempts)}` },
    ).toBe('t4-offline-audio-asset');
    const retainedBlobSize = await page.evaluate(async () => await new Promise<number>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioOfflineMedia');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('media', 'readonly');
        const get = tx.objectStore('media').getAll();
        get.onsuccess = () => { const blob = get.result[0]?.blob; resolve(blob?.size || 0); db.close(); };
        get.onerror = () => reject(get.error);
      };
    }));
    expect(retainedBlobSize).toBe(wavBytes.length);
  } finally {
    await context.close();
  }
});
