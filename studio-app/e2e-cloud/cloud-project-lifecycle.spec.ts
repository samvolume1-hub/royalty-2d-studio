import { expect, test, type APIRequestContext, type BrowserContext } from '@playwright/test';
import { env } from 'node:process';

const baseURL = env.STUDIO_BASE_URL || 'https://royalty-2d-studio.onrender.com';

type CloudProject = {
  id: string;
  name: string;
  shapes: unknown[];
};

async function pause(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForCloudReady(api: APIRequestContext): Promise<void> {
  let lastState = 'no response';
  for (let attempt = 0; attempt < 24; attempt += 1) {
    try {
      const response = await api.get(`${baseURL}/api/cloud/status`, { timeout: 15_000 });
      if (response.ok()) {
        const status = await response.json();
        if (status.databaseConfigured && status.databaseConnected) return;
        lastState = `configured=${status.databaseConfigured}, connected=${status.databaseConnected}`;
      } else {
        lastState = `HTTP ${response.status()}`;
      }
    } catch (error) {
      lastState = error instanceof Error ? error.message : String(error);
    }
    await pause(5_000);
  }
  throw new Error(`Live cloud database did not become ready: ${lastState}`);
}

async function listCloudProjects(api: APIRequestContext): Promise<CloudProject[]> {
  const response = await api.get(`${baseURL}/api/cloud/projects`);
  expect(response.ok(), 'GET /api/cloud/projects should succeed').toBe(true);
  const payload = await response.json();
  return Array.isArray(payload.projects) ? payload.projects as CloudProject[] : [];
}

async function listVersions(api: APIRequestContext, projectId: string): Promise<Array<{ version_number: number }>> {
  const response = await api.get(`${baseURL}/api/cloud/projects/${encodeURIComponent(projectId)}/versions`);
  expect(response.ok(), 'project version listing should succeed').toBe(true);
  const payload = await response.json();
  return Array.isArray(payload.versions) ? payload.versions : [];
}

function isVersionCreate(response: { url(): string; request(): { method(): string } }): boolean {
  return /\/api\/cloud\/projects\/[^/]+\/versions$/.test(new URL(response.url()).pathname)
    && response.request().method() === 'POST';
}

function isProjectSave(response: { url(): string; request(): { method(): string } }): boolean {
  return new URL(response.url()).pathname === '/api/cloud/projects'
    && response.request().method() === 'PUT';
}

test('live shared cloud project survives clean-browser reopen, version snapshots, edit, and delete', async ({ browser, request }) => {
  test.setTimeout(300_000);
  const api = request;
  const contexts: BrowserContext[] = [];
  let projectId: string | undefined;
  const fixtureName = `T2 Cloud Lifecycle ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const updatedName = `${fixtureName} Updated`;

  try {
    await waitForCloudReady(api);
    const beforeProjects = await listCloudProjects(api);
    // Ignore other concurrent disposable T2 fixtures; each run owns only its own unique ID.
    const beforeIds = new Set(beforeProjects.filter((project) => !/^(T2 Cloud Lifecycle |T3-Project-)/.test(project.name)).map((project) => project.id));

    // Browser A creates and saves a uniquely named disposable project.
    const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    contexts.push(contextA);
    const pageA = await contextA.newPage();
    await pageA.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await expect(pageA.getByText('Royalty 2D Studio', { exact: true })).toBeVisible({ timeout: 60_000 });

    await pageA.getByRole('button', { name: 'file', exact: true }).click();
    await pageA.getByRole('button', { name: 'New Project', exact: true }).click();
    const nameInputA = pageA.getByRole('textbox', { name: 'Project name' });
    await expect(nameInputA).toBeVisible();
    await nameInputA.fill(fixtureName);

    const firstSave = pageA.waitForResponse(isProjectSave, { timeout: 60_000 });
    const firstVersion = pageA.waitForResponse(isVersionCreate, { timeout: 60_000 });
    await pageA.getByTitle('Save to this device and the shared cloud workspace').click();
    const [firstSaveResponse, firstVersionResponse] = await Promise.all([firstSave, firstVersion]);
    expect(firstSaveResponse.ok()).toBe(true);
    expect(firstVersionResponse.ok()).toBe(true);

    let projects = await listCloudProjects(api);
    const created = projects.find((project) => project.name === fixtureName);
    expect(created, 'the new project should be present in the shared cloud list').toBeDefined();
    projectId = created!.id;
    expect(beforeIds.has(projectId)).toBe(false);
    expect(await listVersions(api, projectId)).toHaveLength(1);

    // Add real vector content, rename, and save a second snapshot.
    await pageA.getByTitle('Vector Rectangle').click();
    const stageA = pageA.locator('.checker-bg svg').first();
    const bounds = await stageA.boundingBox();
    expect(bounds).not.toBeNull();
    const x = bounds!.x + Math.min(140, bounds!.width * 0.25);
    const y = bounds!.y + Math.min(120, bounds!.height * 0.25);
    await pageA.mouse.move(x, y);
    await pageA.mouse.down();
    await pageA.mouse.move(x + 90, y + 70, { steps: 6 });
    await pageA.mouse.up();

    await nameInputA.fill(updatedName);
    const secondSave = pageA.waitForResponse(isProjectSave, { timeout: 60_000 });
    const secondVersion = pageA.waitForResponse(isVersionCreate, { timeout: 60_000 });
    await pageA.getByTitle('Save to this device and the shared cloud workspace').click();
    const [secondSaveResponse, secondVersionResponse] = await Promise.all([secondSave, secondVersion]);
    expect(secondSaveResponse.ok()).toBe(true);
    expect(secondVersionResponse.ok()).toBe(true);

    projects = await listCloudProjects(api);
    const updated = projects.find((project) => project.id === projectId);
    expect(updated?.name).toBe(updatedName);
    expect(updated?.shapes.length).toBeGreaterThan(0);
    expect(await listVersions(api, projectId)).toHaveLength(2);

    // Browser B has a clean profile and must retrieve the project from the cloud.
    const contextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    contexts.push(contextB);
    const pageB = await contextB.newPage();
    await pageB.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await pageB.reload();
    await expect(pageB.getByText('Royalty 2D Studio', { exact: true })).toBeVisible({ timeout: 60_000 });
    await pageB.getByTitle('Projects Manager').click();

    const rowB = pageB.getByText(updatedName, { exact: true }).locator('xpath=../..');
    await expect(rowB).toBeVisible();
    await rowB.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(pageB.getByRole('textbox', { name: 'Project name' })).toHaveValue(updatedName);
    const stageB = pageB.locator('.checker-bg svg').first();
    await expect.poll(() => stageB.locator('path, rect, ellipse, polygon').count()).toBeGreaterThan(0);

    // Delete only the disposable fixture through the application UI.
    await pageB.getByTitle('Projects Manager').click();
    const deleteRow = pageB.getByText(updatedName, { exact: true }).locator('xpath=../..');
    await expect(deleteRow).toBeVisible();
    await deleteRow.getByTitle('Delete project').click();
    await expect(deleteRow).toHaveCount(0);
    await expect.poll(async () => (await listCloudProjects(api)).some((project) => project.id === projectId)).toBe(false);
    expect(await listVersions(api, projectId)).toHaveLength(0);

    // Confirm the test did not remove any project that existed before it started.
    const afterIds = new Set((await listCloudProjects(api)).map((project) => project.id));
    for (const id of beforeIds) expect(afterIds.has(id)).toBe(true);

    // Browser C is another clean profile; the deleted fixture must not reappear.
    const contextC = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    contexts.push(contextC);
    const pageC = await contextC.newPage();
    await pageC.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await expect(pageC.getByText('Royalty 2D Studio', { exact: true })).toBeVisible({ timeout: 60_000 });
    await pageC.getByTitle('Projects Manager').click();
    await expect(pageC.getByText(updatedName, { exact: true })).toHaveCount(0);
  } finally {
    // Cleanup is restricted to the unique test ID created by this test.
    if (projectId) {
      await api.delete(`${baseURL}/api/cloud/projects/${encodeURIComponent(projectId)}`).catch(() => undefined);
    }
    for (const context of contexts) await context.close().catch(() => undefined);
  }
});
