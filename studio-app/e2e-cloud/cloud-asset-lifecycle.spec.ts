import { Buffer } from 'node:buffer';
import { env } from 'node:process';
import {
  expect,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test';

const baseURL = env.STUDIO_BASE_URL || 'https://royalty-2d-studio.onrender.com';

type CloudAsset = {
  id: string;
  project_id: string | null;
  bucket_name: string;
  file_name: string;
  mime_type: string;
  // PostgreSQL BIGINT values are serialized as decimal strings by the API.
  byte_size: number | string;
  metadata?: Record<string, unknown>;
};

type CloudProject = {
  id: string;
  name: string;
  updatedAt: string;
  shapes: unknown[];
  mediaItems?: Array<{ id?: string; cloudAssetId?: string; name?: string }>;
  audio?: { cloudAssetId?: string; fileName?: string };
};

async function pause(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForStorageReady(api: APIRequestContext): Promise<void> {
  let lastState = 'no response';
  for (let attempt = 0; attempt < 24; attempt += 1) {
    try {
      const response = await api.get(`${baseURL}/api/cloud/status`, { timeout: 15_000 });
      if (response.ok()) {
        const status = await response.json();
        const sensitiveKeys = Object.keys(status).filter((key) => /secret|access.?key|credential/i.test(key));
        expect(sensitiveKeys, 'cloud status must not expose storage credentials').toEqual([]);
        if (status.databaseConfigured && status.databaseConnected) {
          expect(status.storageConfigured, 'S3-compatible object storage must be configured').toBe(true);
          expect(status.buckets).toContain('imported-assets');
          expect(status.buckets).toContain('audio-assets');
          return;
        }
        lastState = `databaseConfigured=${status.databaseConfigured}, databaseConnected=${status.databaseConnected}`;
      } else {
        lastState = `HTTP ${response.status()}`;
      }
    } catch (error) {
      lastState = error instanceof Error ? error.message : String(error);
    }
    await pause(5_000);
  }
  throw new Error(`Live cloud storage did not become ready: ${lastState}`);
}

async function listAssets(api: APIRequestContext): Promise<CloudAsset[]> {
  const response = await api.get(`${baseURL}/api/cloud/assets`);
  expect(response.ok(), 'cloud asset listing should succeed').toBe(true);
  const payload = await response.json();
  return Array.isArray(payload.assets) ? payload.assets as CloudAsset[] : [];
}

async function listProjects(api: APIRequestContext): Promise<CloudProject[]> {
  const response = await api.get(`${baseURL}/api/cloud/projects`);
  expect(response.ok(), 'cloud project listing should succeed').toBe(true);
  const payload = await response.json();
  return Array.isArray(payload.projects) ? payload.projects as CloudProject[] : [];
}

async function readLocalProject(page: Page, projectId: string): Promise<Record<string, unknown> | null> {
  return page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open local Studio database.'));
    });
    try {
      return await new Promise<Record<string, unknown> | null>((resolve, reject) => {
        const transaction = db.transaction('projects', 'readonly');
        const request = transaction.objectStore('projects').get(id);
        request.onsuccess = () => resolve((request.result as Record<string, unknown> | undefined) || null);
        request.onerror = () => reject(request.error || new Error('Unable to read local Studio project.'));
      });
    } finally {
      db.close();
    }
  }, projectId);
}


async function cleanupKnownFailedFixture(api: APIRequestContext): Promise<void> {
  // Exact names from the first failed T3 run; never sweep arbitrary user projects or assets.
  const staleFileName = 'T3-Failed-1798192565664-5awtkp.wav';
  const staleProjectName = 'T3-Project-1798192565664-5awtkp';
  const staleAsset = (await listAssets(api)).find((asset) => asset.file_name === staleFileName);
  if (staleAsset) {
    const cleanup = await api.delete(`${baseURL}/api/cloud/assets/${encodeURIComponent(staleAsset.id)}`);
    expect(cleanup.ok(), 'the stale disposable upload metadata should be removable').toBe(true);
  }
  const staleProject = (await listProjects(api)).find((project) => project.name === staleProjectName);
  if (staleProject) {
    const cleanup = await api.delete(`${baseURL}/api/cloud/projects/${encodeURIComponent(staleProject.id)}`);
    expect(cleanup.ok(), 'the stale disposable project should be removable').toBe(true);
  }
}

async function getDownloadUrl(api: APIRequestContext, assetId: string): Promise<{ url: string; expiresIn: number }> {
  const response = await api.get(`${baseURL}/api/cloud/assets/${encodeURIComponent(assetId)}/download`);
  expect(response.ok(), 'signed asset download URL should be issued').toBe(true);
  return await response.json() as { url: string; expiresIn: number };
}

async function fetchSignedBytes(page: Page, url: string): Promise<{ status: number; contentType: string | null; base64: string }> {
  return page.evaluate(async (signedUrl) => {
    const response = await fetch(signedUrl);
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return {
      status: response.status,
      contentType: response.headers.get('content-type'),
      base64: btoa(binary),
    };
  }, url);
}

function makeSilentWav(): Buffer {
  const sampleRate = 44_100;
  const sampleCount = sampleRate;
  const dataBytes = sampleCount * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  // A valid one-second, mono, 16-bit PCM silent WAV.
  return wav;
}

function isProjectSave(response: { url(): string; request(): { method(): string } }): boolean {
  return new URL(response.url()).pathname === '/api/cloud/projects'
    && response.request().method() === 'PUT';
}

function isVersionCreate(response: { url(): string; request(): { method(): string } }): boolean {
  return /\/api\/cloud\/projects\/[^/]+\/versions$/.test(new URL(response.url()).pathname)
    && response.request().method() === 'POST';
}

async function createProject(page: Page, api: APIRequestContext, name: string): Promise<string> {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'file', exact: true }).click();
  await page.getByRole('button', { name: 'New Project', exact: true }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill(name);

  const savePromise = page.waitForResponse(isProjectSave, { timeout: 60_000 });
  const versionPromise = page.waitForResponse(isVersionCreate, { timeout: 60_000 });
  await page.getByTitle('Save to this device and the shared cloud workspace').click();
  const [saveResponse, versionResponse] = await Promise.all([savePromise, versionPromise]);
  expect(saveResponse.ok()).toBe(true);
  expect(versionResponse.ok()).toBe(true);

  const created = (await listProjects(api)).find((project) => project.name === name);
  expect(created, 'the disposable cloud project should be listed').toBeDefined();
  return created!.id;
}

async function openProjectInFreshBrowser(page: Page, name: string): Promise<void> {
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Royalty 2D Studio', { exact: true })).toBeVisible({ timeout: 60_000 });
  await page.getByTitle('Projects Manager').click();
  const row = page.getByText(name, { exact: true }).locator('xpath=../..');
  await expect(row).toBeVisible({ timeout: 60_000 });
  await row.getByRole('button', { name: 'Open', exact: true }).click();
}

test('JSON library assets upload, stay private, hydrate in a clean browser, and delete', async ({ browser, request }) => {
  test.setTimeout(180_000);
  const api = request;
  await waitForStorageReady(api);
  await cleanupKnownFailedFixture(api);

  const beforeIds = new Set((await listAssets(api)).map((asset) => asset.id));
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const assetName = `T3-Library-${suffix}`;
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=',
    'base64',
  );
  const contexts: BrowserContext[] = [];
  let libraryAssetId: string | undefined;
  let cloudRowId: string | undefined;
  let signedDownloadUrl: string | undefined;

  try {
    const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    contexts.push(contextA);
    const pageA = await contextA.newPage();
    await pageA.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await expect(pageA.getByText('Royalty 2D Studio', { exact: true })).toBeVisible({ timeout: 60_000 });
    await pageA.locator('header nav').getByRole('button', { name: 'Assets', exact: true }).click();

    pageA.on('request', (requestEvent) => {
      if (new URL(requestEvent.url()).pathname === '/api/cloud/assets/presign' && requestEvent.method() === 'POST') {
        const body = requestEvent.postDataJSON() as { metadata?: { assetId?: string } };
        libraryAssetId = body.metadata?.assetId;
      }
    });
    const uploadPromise = pageA.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/cloud/assets/presign' && response.request().method() === 'POST',
      { timeout: 60_000 },
    );
    const putPromise = pageA.waitForResponse(
      (response) => response.request().method() === 'PUT' && response.url().includes('X-Amz-Signature='),
      { timeout: 60_000 },
    );
    await pageA.locator('input[type="file"][accept=".svg,.png,.jpg,.jpeg,.webp"]').setInputFiles({
      name: `${assetName}.png`,
      mimeType: 'image/png',
      buffer: png,
    });
    const [uploadResponse, putResponse] = await Promise.all([uploadPromise, putPromise]);
    expect(uploadResponse.status()).toBe(201);
    expect(putResponse.ok(), 'library JSON bytes must upload through the signed PUT URL').toBe(true);
    await expect(pageA.getByText(assetName, { exact: true })).toBeVisible();
    expect(libraryAssetId).toBeTruthy();

    const rows = await listAssets(api);
    const row = rows.find((asset) => asset.metadata?.assetId === libraryAssetId);
    expect(row, 'the library JSON object should have cloud metadata').toBeDefined();
    cloudRowId = row!.id;
    expect(beforeIds.has(cloudRowId)).toBe(false);
    expect(row!.bucket_name).toBe('imported-assets');
    expect(row!.file_name).toMatch(/\.json$/);
    expect(row!.mime_type).toBe('application/json');
    const libraryByteSize = Number(row!.byte_size);
    expect(Number.isSafeInteger(libraryByteSize), 'library byte_size must be a safe integer').toBe(true);
    expect(libraryByteSize).toBeGreaterThan(0);
    expect(libraryByteSize).toBeLessThanOrEqual(8 * 1024 * 1024);

    const download = await getDownloadUrl(api, cloudRowId);
    signedDownloadUrl = download.url;
    expect(download.expiresIn).toBe(300);
    const downloaded = await fetchSignedBytes(pageA, download.url);
    expect(downloaded.status).toBe(200);
    expect(downloaded.contentType).toContain('application/json');
    const assetJson = JSON.parse(Buffer.from(downloaded.base64, 'base64').toString('utf8'));
    expect(assetJson.id).toBe(libraryAssetId);
    expect(assetJson.name).toBe(assetName);
    expect(assetJson.thumbnailUrl).toMatch(/^data:image\/png;base64,/);

    const unsignedUrl = new URL(download.url);
    unsignedUrl.search = '';
    const unsignedResponse = await api.get(unsignedUrl.toString());
    expect([403, 404]).toContain(unsignedResponse.status());

    // Browser B has no IndexedDB or local asset cache; it must hydrate the library JSON from cloud.
    const contextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    contexts.push(contextB);
    const pageB = await contextB.newPage();
    await pageB.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await pageB.locator('header nav').getByRole('button', { name: 'Assets', exact: true }).click();
    await expect(pageB.getByText(assetName, { exact: true })).toBeVisible({ timeout: 60_000 });

    const assetCard = pageB.getByText(assetName, { exact: true }).locator('xpath=../..');
    await assetCard.getByTitle('Delete imported asset').click();
    await expect.poll(async () => (await listAssets(api)).some((asset) => asset.id === cloudRowId)).toBe(false);

    const deletedObjectResponse = await api.get(signedDownloadUrl);
    expect(deletedObjectResponse.status()).toBe(404);

    const contextC = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    contexts.push(contextC);
    const pageC = await contextC.newPage();
    await pageC.goto(baseURL, { waitUntil: 'domcontentloaded' });
    await pageC.locator('header nav').getByRole('button', { name: 'Assets', exact: true }).click();
    await expect(pageC.getByText(assetName, { exact: true })).toHaveCount(0);

    const afterIds = new Set((await listAssets(api)).map((asset) => asset.id));
    for (const id of beforeIds) expect(afterIds.has(id)).toBe(true);
  } finally {
    if (cloudRowId) {
      await api.delete(`${baseURL}/api/cloud/assets/${encodeURIComponent(cloudRowId)}`).catch(() => undefined);
    }
    for (const context of contexts) await context.close().catch(() => undefined);
  }
});

test('signed media upload verifies bytes, browser CORS, failure cleanup, clean-browser hydration, expiry, and deletion', async ({ browser, request }) => {
  test.setTimeout(420_000);
  const api = request;
  await waitForStorageReady(api);

  await cleanupKnownFailedFixture(api);

  const beforeProjects = await listProjects(api);
  const beforeProjectIds = new Set(beforeProjects.map((project) => project.id));
  const beforeAssets = await listAssets(api);
  const beforeAssetIds = new Set(beforeAssets.map((asset) => asset.id));
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const projectName = `T3-Project-${suffix}`;
  const failedFileName = `T3-Failed-${suffix}.wav`;
  const audioFileName = `T3-Audio-${suffix}.wav`;
  const wav = makeSilentWav();
  const contexts: BrowserContext[] = [];
  let projectId: string | undefined;
  let otherProjectId: string | undefined;
  let failedAssetId: string | undefined;
  let mediaAssetId: string | undefined;
  let mediaDownloadUrl: string | undefined;
  let expiryAssetId: string | undefined;

  try {
    const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    contexts.push(contextA);
    const pageA = await contextA.newPage();
    projectId = await createProject(pageA, api, projectName);

    // Force a network-level PUT failure. The client must remove the presigned metadata row.
    await pageA.route('**/*', async (route) => {
      const requestEvent = route.request();
      if (requestEvent.method() === 'PUT' && requestEvent.url().includes('X-Amz-Signature=')) {
        await route.abort();
      } else {
        await route.continue();
      }
    });
    const failedPresignPromise = pageA.waitForResponse(
      (response) => new URL(response.url()).pathname === '/api/cloud/assets/presign' && response.request().method() === 'POST',
      { timeout: 60_000 },
    );
    const failedPutPromise = pageA.waitForEvent(
      'requestfailed',
      (requestEvent) => requestEvent.method() === 'PUT' && requestEvent.url().includes('X-Amz-Signature='),
    );
    await pageA.locator('input[type="file"]').last().setInputFiles({
      name: failedFileName,
      mimeType: 'audio/wav',
      buffer: wav,
    });
    const failedPresignResponse = await failedPresignPromise;
    const failedPresign = await failedPresignResponse.json();
    failedAssetId = failedPresign.asset.id;
    await failedPutPromise;
    await expect.poll(async () => (await listAssets(api)).some((asset) => asset.id === failedAssetId)).toBe(false);
    // Wait for the app's local-first import handler to finish recording the failed file.
    // Its offline-media retry may legitimately issue another presign on the next save.
    await expect.poll(async () => {
      const local = await readLocalProject(pageA, projectId!);
      return (local?.audio as { fileName?: string } | undefined)?.fileName;
    }, { timeout: 30_000 }).toBe(failedFileName);
    await pageA.unroute('**/*');

    // A prior failed local import may be retried from IndexedDB during the next save.
    // Match this presign by the requested filename rather than accidentally observing that retry.
    const presignPromise = pageA.waitForResponse(
      (response) => {
        if (new URL(response.url()).pathname !== '/api/cloud/assets/presign' || response.request().method() !== 'POST') return false;
        const body = response.request().postDataJSON() as { fileName?: string };
        return body.fileName === audioFileName;
      },
      { timeout: 60_000 },
    );
    await pageA.locator('input[type="file"]').last().setInputFiles({
      name: audioFileName,
      mimeType: 'audio/wav',
      buffer: wav,
    });
    const presignResponse = await presignPromise;
    const presign = await presignResponse.json();
    mediaAssetId = presign.asset.id;
    expect(presign.asset.file_name).toBe(audioFileName);
    expect(presign.expiresIn).toBe(300);
    expect(presign.headers['Content-Type']).toBe('audio/wav');

    const mediaRow = (await listAssets(api)).find((asset) => asset.id === mediaAssetId);
    expect(mediaRow, 'uploaded media must have a metadata row').toBeDefined();
    expect(mediaRow!.bucket_name).toBe('audio-assets');
    expect(mediaRow!.file_name).toBe(audioFileName);
    expect(mediaRow!.mime_type).toBe('audio/wav');
    const mediaByteSize = Number(mediaRow!.byte_size);
    expect(Number.isSafeInteger(mediaByteSize), 'media byte_size must be a safe integer').toBe(true);
    expect(mediaByteSize).toBe(wav.length);
    expect(mediaRow!.project_id).toBeTruthy();

    const download = await getDownloadUrl(api, mediaAssetId!);
    mediaDownloadUrl = download.url;
    let downloaded: Awaited<ReturnType<typeof fetchSignedBytes>> | undefined;
    // The presign row is created before the browser PUT. Poll the signed GET so the
    // assertion proves the exact uploaded bytes are available, not merely that a PUT fired.
    await expect.poll(async () => {
      try {
        downloaded = await fetchSignedBytes(pageA, download.url);
        return downloaded.status;
      } catch {
        return 0;
      }
    }, { timeout: 30_000 }).toBe(200);
    expect(downloaded!.contentType).toContain('audio/wav');
    expect(Buffer.from(downloaded!.base64, 'base64').equals(wav)).toBe(true);

    const unsignedUrl = new URL(download.url);
    unsignedUrl.search = '';
    const unsignedResponse = await api.get(unsignedUrl.toString());
    expect([403, 404]).toContain(unsignedResponse.status());

    // Wait for the local-first autosave to durably store the uploaded asset reference.
    // The live API test then uses the current server revision to verify metadata association.
    await expect.poll(async () => {
      const local = await readLocalProject(pageA, projectId!);
      const audio = local?.audio as { cloudAssetId?: string } | undefined;
      return audio?.cloudAssetId;
    }, { timeout: 30_000 }).toBe(mediaAssetId);

    const saveButton = pageA.locator('button[title*="shared cloud workspace"], button[title^="Saved on this device"]');
    await expect.poll(async () => (await saveButton.innerText()).trim(), { timeout: 30_000 })
      .toMatch(/^(Saved|Local)$/);

    const localProject = await readLocalProject(pageA, projectId!);
    expect(localProject, 'the imported project must remain available in local IndexedDB').toBeTruthy();
    await expect.poll(async () => {
      const local = await readLocalProject(pageA, projectId!) as { mediaItems?: Array<{ cloudAssetId?: string }> } | undefined;
      return local?.mediaItems?.some((item) => item.cloudAssetId === mediaAssetId) ?? false;
    }, { timeout: 30_000 }).toBe(true);

    // Verify the application's own local-first autosave publishes the media reference.
    // Do not write directly through the test API: that would bypass the behavior under test.
    await expect.poll(async () => {
      const savedProject = (await listProjects(api)).find((project) => project.id === projectId);
      return savedProject?.audio?.cloudAssetId;
    }, { timeout: 30_000 }).toBe(mediaAssetId);

    const savedProject = (await listProjects(api)).find((project) => project.id === projectId);
    expect(savedProject?.mediaItems?.some((item) => item.cloudAssetId === mediaAssetId)).toBe(true);

    // Verify cross-project deletion only after the owning project has durably claimed this media asset.
    if (process.env.TEST_PROJECT_SCOPED_DELETE === 'true') {
      otherProjectId = await createProject(pageA, api, `T3-Other-${suffix}`);
      expect(otherProjectId).not.toBe(projectId);
      const crossProjectDelete = await api.delete(
        `${baseURL}/api/cloud/projects/${encodeURIComponent(otherProjectId)}/assets/${encodeURIComponent(mediaAssetId!)}`,
      );
      expect(crossProjectDelete.ok(), 'project-scoped asset deletion should be available').toBe(true);
      expect((await crossProjectDelete.json()).deleted).toBe(false);
      expect((await listAssets(api)).some((asset) => asset.id === mediaAssetId)).toBe(true);
      const removeOtherProject = await api.delete(`${baseURL}/api/cloud/projects/${encodeURIComponent(otherProjectId)}`);
      expect(removeOtherProject.ok()).toBe(true);
      otherProjectId = undefined;
    }

    // Browser B starts with an empty profile and hydrates the media from its signed download URL.
    const contextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    contexts.push(contextB);
    const pageB = await contextB.newPage();
    await openProjectInFreshBrowser(pageB, projectName);
    await pageB.locator('header nav').getByRole('button', { name: 'Audio', exact: true }).click();
    await expect(pageB.getByText(audioFileName, { exact: true })).toBeVisible();
    const hydratedAudioSrc = await pageB.locator('audio[controls]:visible').evaluate((element) => (element as HTMLAudioElement).src);
    expect(hydratedAudioSrc.startsWith('blob:')).toBe(true);

    if (process.env.TEST_PROJECT_SCOPED_DELETE === 'true') {
      const ownProjectDelete = await api.delete(
        `${baseURL}/api/cloud/projects/${encodeURIComponent(projectId!)}/assets/${encodeURIComponent(mediaAssetId!)}`,
      );
      expect(ownProjectDelete.ok(), 'the owning project must be able to delete its own media asset').toBe(true);
      expect((await ownProjectDelete.json()).deleted).toBe(true);
      await expect.poll(async () => (await listAssets(api)).some((asset) => asset.id === mediaAssetId)).toBe(false);
      expect((await api.get(mediaDownloadUrl!)).status()).toBe(404);
    }

    // Delete the disposable project; the server must remove its media object and metadata.
    await pageB.getByTitle('Projects Manager').click();
    const projectRow = pageB.getByText(projectName, { exact: true }).locator('xpath=../..');
    await expect(projectRow).toBeVisible();
    await projectRow.getByTitle('Delete project').click();
    await expect(projectRow).toHaveCount(0);
    await expect.poll(async () => (await listProjects(api)).some((project) => project.id === projectId)).toBe(false);
    await expect.poll(async () => (await listAssets(api)).some((asset) => asset.id === mediaAssetId)).toBe(false);

    const deletedMediaResponse = await api.get(mediaDownloadUrl);
    expect(deletedMediaResponse.status()).toBe(404);

    const afterProjectIds = new Set((await listProjects(api)).map((project) => project.id));
    for (const id of beforeProjectIds) expect(afterProjectIds.has(id)).toBe(true);
    const afterAssetIds = new Set((await listAssets(api)).map((asset) => asset.id));
    for (const id of beforeAssetIds) expect(afterAssetIds.has(id)).toBe(true);

    // An unuploaded presigned URL must be rejected after its requested short expiry.
    const expiryResponse = await api.post(`${baseURL}/api/cloud/assets/presign`, {
      data: {
        bucket: 'audio-assets',
        fileName: `T3-Expired-${suffix}.wav`,
        mimeType: 'audio/wav',
        byteSize: 4,
        expiresInSeconds: 5,
      },
    });
    expect(expiryResponse.status()).toBe(201);
    const expiry = await expiryResponse.json();
    expiryAssetId = expiry.asset.id;
    expect(expiry.expiresIn).toBe(5);
    expect(new URL(expiry.url).searchParams.get('X-Amz-Expires')).toBe('5');

    await pause(7_000);
    const expiredStatus = await pageA.evaluate(async ({ url, mimeType }) => {
      try {
        const response = await fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': mimeType },
          body: new Uint8Array([1, 2, 3, 4]),
        });
        return response.status;
      } catch {
        return 0;
      }
    }, { url: expiry.url as string, mimeType: 'audio/wav' });
    expect(expiredStatus).toBe(403);

    await api.delete(`${baseURL}/api/cloud/assets/${encodeURIComponent(expiryAssetId!)}`);
    await expect.poll(async () => (await listAssets(api)).some((asset) => asset.id === expiryAssetId)).toBe(false);
  } finally {
    if (otherProjectId) {
      await api.delete(`${baseURL}/api/cloud/projects/${encodeURIComponent(otherProjectId)}`).catch(() => undefined);
    }
    if (projectId) {
      await api.delete(`${baseURL}/api/cloud/projects/${encodeURIComponent(projectId)}`).catch(() => undefined);
    }
    for (const id of [failedAssetId, mediaAssetId, expiryAssetId]) {
      if (id) await api.delete(`${baseURL}/api/cloud/assets/${encodeURIComponent(id)}`).catch(() => undefined);
    }
    for (const context of contexts) await context.close().catch(() => undefined);
  }
});
