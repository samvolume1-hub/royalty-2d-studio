import { expect, test, type Page } from '@playwright/test';

type CloudProject = {
  id: string;
  name: string;
  updatedAt: string;
  mediaItems?: Array<Record<string, unknown>>;
  audio?: Record<string, unknown>;
  scene?: { props?: Array<Record<string, unknown>>; activeVfx?: string; vfxIntensity?: number; vfxWind?: number };
  shapes?: Array<Record<string, unknown>>;
  tracks?: Array<Record<string, unknown>>;
  pendingMediaAssetDeletes?: Array<{ mediaId: string; cloudAssetId?: string }>;
};

type CloudMock = {
  projects: Map<string, CloudProject>;
  deletedAssets: string[];
};

async function installCloudMock(page: Page): Promise<CloudMock> {
  const mock: CloudMock = { projects: new Map(), deletedAssets: [] };
  await page.route('**/api/cloud/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname.replace('/api/cloud', '');
    const method = request.method();

    if (pathname === '/projects' && method === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, projects: [...mock.projects.values()] }),
      });
    }

    if (pathname === '/projects' && method === 'PUT') {
      const payload = request.postDataJSON() as { project: CloudProject };
      const project = payload.project;
      const updatedAt = project.updatedAt || new Date().toISOString();
      mock.projects.set(project.id, { ...project, updatedAt });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, updatedAt }),
      });
    }

    if (pathname.endsWith('/versions') && method === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, version: { id: 'test-version', version_number: 1, created_at: new Date().toISOString() } }),
      });
    }

    if (/^\/projects\/[^/]+\/assets\/[^/]+$/.test(pathname) && method === 'DELETE') {
      mock.deletedAssets.push(decodeURIComponent(pathname.split('/').pop() || ''));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, deleted: true }),
      });
    }

    if (pathname.startsWith('/assets/') && method === 'DELETE') {
      mock.deletedAssets.push(decodeURIComponent(pathname.split('/').pop() || ''));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, deleted: true }),
      });
    }

    if (pathname === '/status') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, connected: true, storageConfigured: true, buckets: [] }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    });
  });
  return mock;
}

async function createProject(page: Page, name: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'file', exact: true }).click();
  await page.getByRole('button', { name: 'New Project', exact: true }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill(name);
}

async function saveProject(page: Page): Promise<void> {
  await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').first().click();
}

async function waitForActiveProject(page: Page, name: string): Promise<void> {
  await expect(page.getByTestId('active-project-name')).toHaveValue(name, { timeout: 15_000 });
}

async function readStoredProject(page: Page, name: string): Promise<CloudProject | null> {
  return page.evaluate(async (projectName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open Studio database.'));
    });
    try {
      return await new Promise<CloudProject | null>((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const request = tx.objectStore('projects').getAll();
        request.onsuccess = () => {
          const project = (request.result as CloudProject[]).find((item) => item.name === projectName);
          resolve(project || null);
        };
        request.onerror = () => reject(request.error || new Error('Unable to read saved Studio project.'));
      });
    } finally {
      db.close();
    }
  }, name);
}

async function seedAudioMedia(page: Page, projectName: string): Promise<string> {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open Studio database.'));
    });
    const mediaId = 't8-undo-audio-media';
    const cloudAssetId = 't8-undo-audio-cloud-asset';
    let projectId = '';
    try {
      const project = await new Promise<any>((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const request = tx.objectStore('projects').getAll();
        request.onsuccess = () => resolve((request.result as any[]).find((item) => item.name === name) || null);
        request.onerror = () => reject(request.error || new Error('Unable to find test project.'));
      });
      if (!project) throw new Error('Test project was not found in IndexedDB.');

      project.mediaItems = [{
        id: mediaId, name: 'undo-dialogue.wav', kind: 'audio', mimeType: 'audio/wav',
        cloudAssetId, durationSec: 1, visible: true, opacity: 1, x: 0, y: 0, scale: 1,
      }];
      project.audio = {
        ...project.audio,
        fileName: 'undo-dialogue.wav',
        durationSec: 1,
        samplePeaks: [0.2, 0.7],
        volume: 1,
        muted: false,
        dialogueText: 'Test dialogue',
        markers: [{ id: 't8-marker', timeSec: 0.5, frame: 12, viseme: 'AI', label: 'AI' }],
        audioUrl: undefined,
        cloudAssetId,
        mediaItemId: mediaId,
      };
      project.updatedAt = new Date(Date.now() + 10_000).toISOString();

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('projects', 'readwrite');
        tx.objectStore('projects').put(project);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Unable to seed media project.'));
        tx.onabort = () => reject(tx.error || new Error('Unable to seed media project.'));
      });
      projectId = project.id as string;
    } finally {
      db.close();
    }

    const mediaDb = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioOfflineMedia', 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('media')) request.result.createObjectStore('media', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open offline media database.'));
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = mediaDb.transaction('media', 'readwrite');
        tx.objectStore('media').put({
          id: mediaId,
          projectId,
          name: 'undo-dialogue.wav',
          mimeType: 'audio/wav',
          bucket: 'audio-assets',
          blob: new Blob(['test audio bytes'], { type: 'audio/wav' }),
          cloudAssetId,
          metadataSynced: true,
          createdAt: new Date().toISOString(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Unable to seed offline media record.'));
        tx.onabort = () => reject(tx.error || new Error('Unable to seed offline media record.'));
      });
    } finally {
      mediaDb.close();
    }
    return projectId;
  }, projectName);
}
async function readOfflineMediaRecord(page: Page, id: string): Promise<{ blobSize: number } | null> {
  return page.evaluate(async (mediaId) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioOfflineMedia', 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('media')) request.result.createObjectStore('media', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open offline media database.'));
    });
    try {
      return await new Promise<{ blobSize: number } | null>((resolve, reject) => {
        const tx = db.transaction('media', 'readonly');
        const request = tx.objectStore('media').get(mediaId);
        request.onsuccess = () => {
          const record = request.result as { blob?: Blob } | undefined;
          resolve(record ? { blobSize: record.blob?.size || 0 } : null);
        };
        request.onerror = () => reject(request.error || new Error('Unable to read offline media record.'));
      });
    } finally {
      db.close();
    }
  }, id);
}

async function seedSceneGrounding(page: Page, projectName: string): Promise<string> {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open Studio database.'));
    });
    try {
      const project = await new Promise<any>((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const request = tx.objectStore('projects').getAll();
        request.onsuccess = () => resolve((request.result as any[]).find((item) => item.name === name) || null);
        request.onerror = () => reject(request.error || new Error('Unable to find test project.'));
      });
      if (!project) throw new Error('Test project was not found in IndexedDB.');
      project.settings.groundY = 200;
      const prop = (id: string, x: number, y: number, rotation: number, grounded: boolean) => ({
        id, assetId: id, name: id, x, y, width: 100, height: 200,
        svgContent: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 200"><rect width="100" height="200" fill="#ffffff" /></svg>',
        scale: 1, rotation, opacity: 1, layer: 'mid', grounded, unglued: !grounded,
      });
      project.scene.props = [
        prop('t8-grounded-prop', 0, 15, 0, true),
        prop('t8-rotated-grounded-prop', 200, 15, 90, true),
        prop('t8-unglued-prop', 100, 15, 0, false),
      ];
      project.updatedAt = new Date(Date.now() + 10_000).toISOString();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('projects', 'readwrite');
        tx.objectStore('projects').put(project);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Unable to seed grounding scene.'));
        tx.onabort = () => reject(tx.error || new Error('Unable to seed grounding scene.'));
      });
      return project.id as string;
    } finally {
      db.close();
    }
  }, projectName);
}

async function seedSceneVfx(page: Page, projectName: string): Promise<string> {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open Studio database.'));
    });
    try {
      const project = await new Promise<any>((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const request = tx.objectStore('projects').getAll();
        request.onsuccess = () => resolve((request.result as any[]).find((item) => item.name === name) || null);
        request.onerror = () => reject(request.error || new Error('Unable to find test project.'));
      });
      if (!project) throw new Error('Test project was not found in IndexedDB.');
      project.scene.activeVfx = 'rain';
      project.scene.vfxIntensity = 72;
      project.scene.vfxWind = 18;
      project.scene.vfxColor = '#8FC7FF';
      project.updatedAt = new Date(Date.now() + 10_000).toISOString();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('projects', 'readwrite');
        tx.objectStore('projects').put(project);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Unable to seed VFX scene.'));
        tx.onabort = () => reject(tx.error || new Error('Unable to seed VFX scene.'));
      });
      return project.id as string;
    } finally {
      db.close();
    }
  }, projectName);
}

async function seedSceneProps(page: Page, projectName: string): Promise<string> {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open Studio database.'));
    });
    try {
      const project = await new Promise<any>((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const request = tx.objectStore('projects').getAll();
        request.onsuccess = () => resolve((request.result as any[]).find((item) => item.name === name) || null);
        request.onerror = () => reject(request.error || new Error('Unable to find test project.'));
      });
      if (!project) throw new Error('Test project was not found in IndexedDB.');
      const makeProp = (id: string, links: Record<string, unknown> = {}) => ({
        id, assetId: `asset-${id}`, name: id, x: 40, y: 60, scale: 1, rotation: 0, opacity: 1, layer: 'mid', ...links,
      });
      project.scene.props = [
        makeProp('t8-parent-prop'),
        makeProp('t8-child-prop', { parentId: 't8-parent-prop', followGoalId: 't8-parent-prop', followStrength: 0.8 }),
      ];
      project.tracks = [
        { id: 't8-parent-track', name: 'Parent position', targetType: 'prop', targetKey: 't8-parent-prop:position', ownerId: 't8-parent-prop', visible: true, locked: false, color: '#fff', keyframes: [{ id: 't8-parent-kf', frame: 1, easing: 'linear', value: 20 }] },
        { id: 't8-child-track', name: 'Child rotation', targetType: 'prop', targetKey: 't8-child-prop:rotation', ownerId: 't8-child-prop', visible: true, locked: false, color: '#fff', keyframes: [{ id: 't8-child-kf', frame: 1, easing: 'linear', value: 10 }] },
      ];
      project.updatedAt = new Date(Date.now() + 10_000).toISOString();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('projects', 'readwrite');
        tx.objectStore('projects').put(project);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Unable to seed scene prop project.'));
        tx.onabort = () => reject(tx.error || new Error('Unable to seed scene prop project.'));
      });
      return project.id as string;
    } finally {
      db.close();
    }
  }, projectName);
}

test('media deletion remains undoable, then removes cloud and local media after history is cleared by reload', async ({ page }) => {
  const cloud = await installCloudMock(page);
  const projectName = 'T8 Media Undo Integrity';
  await createProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => [...cloud.projects.values()].some((item) => item.name === projectName)).toBe(true);

  const projectId = await seedAudioMedia(page, projectName);
  await page.reload();
  await expect(page.getByRole('button', { name: 'file', exact: true })).toBeVisible();
  await waitForActiveProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => cloud.projects.get(projectId)?.mediaItems?.length).toBe(1);

  await page.getByTestId('right-inspector').getByTestId('inspector-tab-layers').click();
  await expect(page.getByTestId('right-inspector').getByTestId('inspector-tab-layers')).toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('right-inspector')).toHaveAttribute('data-media-items-count', '1');
  await expect(page.getByTestId('media-item-t8-undo-audio-media')).toHaveAttribute('data-media-name', 'undo-dialogue.wav');
  await page.getByTestId('delete-media-t8-undo-audio-media').click();
  await expect.poll(() => cloud.projects.get(projectId)?.mediaItems?.length).toBe(0);
  expect(cloud.deletedAssets).toEqual([]);
  expect(cloud.projects.get(projectId)?.pendingMediaAssetDeletes).toEqual([{ mediaId: 't8-undo-audio-media', cloudAssetId: 't8-undo-audio-cloud-asset' }]);
  expect(await readOfflineMediaRecord(page, 't8-undo-audio-media')).toMatchObject({ blobSize: 16 });

  await page.getByTitle('Undo (Ctrl+Z)').click();
  await expect.poll(() => cloud.projects.get(projectId)?.mediaItems?.length).toBe(1);
  expect(cloud.projects.get(projectId)?.pendingMediaAssetDeletes || []).toEqual([]);
  expect(await readOfflineMediaRecord(page, 't8-undo-audio-media')).toMatchObject({ blobSize: 16 });
  expect(cloud.deletedAssets).toEqual([]);

  await page.getByTitle('Redo (Ctrl+Shift+Z)').click();
  await expect.poll(() => cloud.projects.get(projectId)?.mediaItems?.length).toBe(0);
  expect(cloud.projects.get(projectId)?.pendingMediaAssetDeletes).toEqual([{ mediaId: 't8-undo-audio-media', cloudAssetId: 't8-undo-audio-cloud-asset' }]);
  expect(await readOfflineMediaRecord(page, 't8-undo-audio-media')).toMatchObject({ blobSize: 16 });
  expect(cloud.deletedAssets).toEqual([]);

  await page.reload();
  await expect(page.getByRole('button', { name: 'file', exact: true })).toBeVisible();
  await waitForActiveProject(page, projectName);
  await expect.poll(() => cloud.deletedAssets).toEqual(['t8-undo-audio-cloud-asset']);
  await expect.poll(async () => await readOfflineMediaRecord(page, 't8-undo-audio-media')).toBeNull();
  await expect.poll(() => cloud.projects.get(projectId)?.pendingMediaAssetDeletes?.length || 0).toBe(0);
  const saved = await readStoredProject(page, projectName);
  expect(saved?.mediaItems).toEqual([]);
  expect(saved?.audio?.fileName).toBeNull();
  expect(saved?.audio?.cloudAssetId).toBeUndefined();
  expect(saved?.audio?.markers).toEqual([]);
  expect(saved?.pendingMediaAssetDeletes).toEqual([]);
});

test('scene prop deletion cascades tracks and links through undo, redo, and reload', async ({ page }) => {
  const cloud = await installCloudMock(page);
  const projectName = 'T8 Scene Prop Integrity';
  await createProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => [...cloud.projects.values()].some((item) => item.name === projectName)).toBe(true);

  const projectId = await seedSceneProps(page, projectName);
  await page.reload();
  await expect(page.getByRole('button', { name: 'file', exact: true })).toBeVisible();
  await waitForActiveProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => cloud.projects.get(projectId)?.scene?.props?.length).toBe(2);

  await page.getByTestId('workspace-tab-scene').click();
  await page.getByTestId('right-inspector').getByTestId('inspector-tab-scene').click();
  await expect(page.getByTestId('right-inspector').getByTestId('inspector-tab-scene')).toHaveAttribute('data-active', 'true');
  await expect(page.getByTestId('right-inspector')).toHaveAttribute('data-scene-props-count', '2');
  await expect(page.getByTestId('scene-props-header')).toHaveAttribute('data-count', '2');
  await page.getByTestId('delete-prop-t8-parent-prop').click();

  await expect.poll(() => cloud.projects.get(projectId)?.scene?.props?.length).toBe(1);
  let saved = await readStoredProject(page, projectName);
  expect(saved?.scene?.props?.map((prop) => prop.id)).toEqual(['t8-child-prop']);
  expect(saved?.scene?.props?.[0]?.parentId).toBeNull();
  expect(saved?.scene?.props?.[0]?.followGoalId).toBeNull();
  expect(saved?.tracks?.map((track) => track.id)).toEqual(['t8-child-track']);

  await page.getByTitle('Undo (Ctrl+Z)').click();
  await expect.poll(() => cloud.projects.get(projectId)?.scene?.props?.length).toBe(2);
  saved = await readStoredProject(page, projectName);
  expect(saved?.scene?.props?.[1]?.parentId).toBe('t8-parent-prop');
  expect(saved?.tracks?.map((track) => track.id)).toContain('t8-parent-track');

  await page.getByTitle('Redo (Ctrl+Shift+Z)').click();
  await expect.poll(() => cloud.projects.get(projectId)?.scene?.props?.length).toBe(1);
  saved = await readStoredProject(page, projectName);
  expect(saved?.scene?.props?.[0]?.parentId).toBeNull();
  expect(saved?.scene?.props?.[0]?.followGoalId).toBeNull();
  expect(saved?.tracks?.map((track) => track.id)).toEqual(['t8-child-track']);

  await page.reload();
  await expect(page.getByRole('button', { name: 'file', exact: true })).toBeVisible();
  saved = await readStoredProject(page, projectName);
  expect(saved?.scene?.props?.map((prop) => prop.id)).toEqual(['t8-child-prop']);
  expect(saved?.tracks?.map((track) => track.id)).toEqual(['t8-child-track']);
});


test('scene VFX settings persist and render the selected particle overlay', async ({ page }) => {
  const cloud = await installCloudMock(page);
  const projectName = 'T8 Scene VFX Integrity';
  await createProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => [...cloud.projects.values()].some((item) => item.name === projectName)).toBe(true);

  const projectId = await seedSceneVfx(page, projectName);
  await page.reload();
  await expect(page.getByRole('button', { name: 'file', exact: true })).toBeVisible();
  await waitForActiveProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => cloud.projects.get(projectId)?.scene?.activeVfx).toBe('rain');

  await page.getByTestId('workspace-tab-scene').click();
  await expect(page.getByTestId('workspace-tab-scene')).toHaveAttribute('data-active', 'true');
  const viewport = page.getByTestId('viewport-canvas-root');
  await expect(viewport).toHaveAttribute('data-workspace', 'scene');
  await expect(viewport).toHaveAttribute('data-active-vfx', 'rain');
  const particleCanvas = page.getByTestId('particle-vfx-canvas');
  await expect(particleCanvas).toBeVisible();
  await expect(particleCanvas).toHaveAttribute('data-effect', 'rain');
  await expect(particleCanvas).toHaveAttribute('data-intensity', '72');
  await expect(particleCanvas).toHaveAttribute('data-wind', '18');
  await expect.poll(() => particleCanvas.evaluate((canvas: HTMLCanvasElement) => canvas.width > 0 && canvas.height > 0)).toBe(true);
});


test('grounded props stay on the floor through rotation while unglued props remain free', async ({ page }) => {
  const cloud = await installCloudMock(page);
  const projectName = 'T8 Grounding Integrity';
  await createProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => [...cloud.projects.values()].some((item) => item.name === projectName)).toBe(true);

  const projectId = await seedSceneGrounding(page, projectName);
  await page.reload();
  await expect(page.getByRole('button', { name: 'file', exact: true })).toBeVisible();
  await waitForActiveProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => cloud.projects.get(projectId)?.scene?.props?.length).toBe(3);

  await page.getByTestId('workspace-tab-scene').click();
  await expect(page.getByTestId('workspace-tab-scene')).toHaveAttribute('data-active', 'true');
  const grounded = page.locator('[data-scene-prop-id="t8-grounded-prop"]').first();
  const rotated = page.locator('[data-scene-prop-id="t8-rotated-grounded-prop"]').first();
  const unglued = page.locator('[data-scene-prop-id="t8-unglued-prop"]').first();

  await expect(grounded).toHaveAttribute('data-grounded', 'true');
  await expect(grounded).toHaveAttribute('transform', /translate\(0, 100\)/);
  await expect(rotated).toHaveAttribute('data-grounded', 'true');
  await expect(rotated).toHaveAttribute('transform', /translate\(200, 150\) rotate\(90\)/);
  await expect(unglued).toHaveAttribute('data-grounded', 'false');
  await expect(unglued).toHaveAttribute('transform', /translate\(100, 15\)/);
});

async function seedCrossTypeSceneLinks(page: Page, projectName: string): Promise<string> {
  return page.evaluate(async (name) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open Studio database.'));
    });
    try {
      const project = await new Promise<any>((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const request = tx.objectStore('projects').getAll();
        request.onsuccess = () => resolve((request.result as any[]).find((item) => item.name === name) || null);
        request.onerror = () => reject(request.error || new Error('Unable to find test project.'));
      });
      if (!project) throw new Error('Test project was not found in IndexedDB.');

      project.shapes = [{
        id: 't8-shape-parent',
        type: 'rect',
        name: 'T8 Shape Parent',
        layerId: project.layers[0]?.id,
        x: 10, y: 20, width: 40, height: 40, rotation: 0,
        fill: '#ffffff', stroke: '#ffffff', strokeWidth: 1, opacity: 1,
        visible: true, locked: false, closed: true,
      }];
      const prop = (id: string, layer: 'bg' | 'mid' | 'fg', links: Record<string, unknown> = {}) => ({
        id, assetId: id, name: id, x: 100, y: 80, width: 100, height: 100,
        svgContent: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#ffffff" /></svg>',
        scale: 1, rotation: 0, opacity: 1, layer, grounded: false, unglued: true, ...links,
      });
      project.scene.props = [
        prop('t8-mid-prop', 'mid'),
        prop('t8-fg-prop', 'fg'),
        prop('t8-cross-type-child', 'fg', { parentId: 't8-shape-parent', followStrength: 1 }),
        prop('t8-bg-prop', 'bg'),
      ];
      project.tracks = [{
        id: 't8-shape-parent-x',
        name: 'Shape parent X',
        targetType: 'shape',
        targetKey: 't8-shape-parent:x',
        ownerId: 't8-shape-parent',
        visible: true,
        locked: false,
        color: '#fff',
        keyframes: [
          { id: 't8-shape-parent-x-0', frame: 0, easing: 'linear', value: 10 },
          { id: 't8-shape-parent-x-1', frame: 1, easing: 'linear', value: 30 },
        ],
      }];
      project.updatedAt = new Date(Date.now() + 10_000).toISOString();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('projects', 'readwrite');
        tx.objectStore('projects').put(project);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Unable to seed cross-type scene links.'));
        tx.onabort = () => reject(tx.error || new Error('Unable to seed cross-type scene links.'));
      });
      return project.id as string;
    } finally {
      db.close();
    }
  }, projectName);
}


test('scene props inherit animated transforms from vector shapes and respect mid/foreground depth', async ({ page }) => {
  const cloud = await installCloudMock(page);
  const projectName = 'T8 Cross-Type Scene Links';
  await createProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => [...cloud.projects.values()].some((item) => item.name === projectName)).toBe(true);

  const projectId = await seedCrossTypeSceneLinks(page, projectName);
  await page.reload();
  await expect(page.getByRole('button', { name: 'file', exact: true })).toBeVisible();
  await waitForActiveProject(page, projectName);
  await saveProject(page);
  await expect.poll(() => cloud.projects.get(projectId)?.scene?.props?.length).toBe(4);

  await page.getByTestId('workspace-tab-scene').click();
  await expect(page.getByTestId('workspace-tab-scene')).toHaveAttribute('data-active', 'true');
  const child = page.locator('[data-scene-prop-id="t8-cross-type-child"]').first();
  await expect(child).toHaveAttribute('transform', /translate\\(120, 80\\)/);
  await expect(child).toHaveAttribute('transform', /translate\(120, 80\)/);

  const layerOrder = await page.locator('[data-scene-prop-id]').evaluateAll((elements) =>
    elements.map((element) => element.getAttribute('data-scene-prop-id'))
  );
  expect(layerOrder.indexOf('t8-bg-prop')).toBeGreaterThanOrEqual(0);
  expect(layerOrder.indexOf('t8-mid-prop')).toBeGreaterThan(layerOrder.indexOf('t8-bg-prop'));
  expect(layerOrder.indexOf('t8-fg-prop')).toBeGreaterThan(layerOrder.indexOf('t8-mid-prop'));
});
