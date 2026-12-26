import { expect, test, type Page } from '@playwright/test';

async function createProject(page: Page, name: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'file', exact: true }).click();
  await page.getByRole('button', { name: 'New Project', exact: true }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill(name);
}

async function addBoneTrack(page: Page): Promise<void> {
  // New projects include five preset tracks; add a sixth and rename it so tests target it unambiguously.
  await page.getByRole('button', { name: 'Add bone track' }).click();
  await expect(page.getByText('Tracks (6)', { exact: true })).toBeVisible();
  const headRotationRows = page.getByText('Head Rotation', { exact: true });
  await expect(headRotationRows).toHaveCount(2);
  await headRotationRows.last().dblclick();
  const rename = page.getByRole('textbox', { name: 'Rename track Head Rotation' });
  await rename.fill('T6 Test Track');
  await rename.press('Enter');
  await expect(page.getByText('T6 Test Track', { exact: true })).toBeVisible();
  await page.getByText('T6 Test Track', { exact: true }).click();
}

async function saveProject(page: Page): Promise<void> {
  await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').first().click();
}

async function readProject(page: Page, name: string): Promise<{
  name: string;
  tracks: Array<{
    name: string;
    keyframes: Array<{
      frame: number;
      value: number | string;
      easing: string;
      handleIn?: { dt: number; dv: number };
      handleOut?: { dt: number; dv: number };
      handlesBroken?: boolean;
    }>;
  }>;
} | null> {
  return page.evaluate(async (projectName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open Studio database.'));
    });
    try {
      return await new Promise<{
        name: string;
        tracks: Array<{
          name: string;
          keyframes: Array<{
            frame: number;
            value: number | string;
            easing: string;
            handleIn?: { dt: number; dv: number };
            handleOut?: { dt: number; dv: number };
            handlesBroken?: boolean;
          }>;
        }>;
      } | null>((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const request = tx.objectStore('projects').getAll();
        request.onsuccess = () => {
          const project = (request.result as Array<{
            name: string;
            tracks: Array<{
              name: string;
              keyframes: Array<{
                frame: number;
                value: number | string;
                easing: string;
                handleIn?: { dt: number; dv: number };
                handleOut?: { dt: number; dv: number };
                handlesBroken?: boolean;
              }>;
            }>;
          }>).find((item) => item.name === projectName);
          resolve(project || null);
        };
        request.onerror = () => reject(request.error || new Error('Unable to read timeline project.'));
      });
    } finally {
      db.close();
    }
  }, name);
}

test('timeline tracks can be created, renamed, hidden, locked, and deleted', async ({ page }) => {
  await createProject(page, 'T6 Track Operations');
  await addBoneTrack(page);

  await expect(page.getByText('T6 Test Track', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Hide T6 Test Track' }).click();
  await expect(page.getByRole('button', { name: 'Show T6 Test Track' })).toBeVisible();
  await page.getByRole('button', { name: 'Show T6 Test Track' }).click();

  await page.getByRole('button', { name: 'Lock T6 Test Track' }).click();
  await expect(page.getByRole('button', { name: 'Unlock T6 Test Track' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Add keyframe to T6 Test Track at frame/ })).toBeDisabled();
  await expect(page.getByTitle('Insert keyframe at current frame')).toBeDisabled();
  await page.getByRole('button', { name: 'Unlock T6 Test Track' }).click();
  await expect(page.getByTitle('Insert keyframe at current frame')).toBeEnabled();

  await page.getByRole('button', { name: 'Delete T6 Test Track track and keyframes' }).click();
  await expect(page.getByText('Tracks (5)', { exact: true })).toBeVisible();
  await expect(page.getByText('T6 Test Track', { exact: true })).toHaveCount(0);
});

test('keyframes support add, edit, easing, drag-retime, nudge, duplicate, copy/paste, and delete', async ({ page }) => {
  await createProject(page, 'T6 Keyframe Operations');
  await addBoneTrack(page);

  await page.getByRole('spinbutton', { name: 'Current frame' }).fill('12');
  await page.getByRole('button', { name: 'Add keyframe to T6 Test Track at frame 12' }).click();
  let key = page.locator('button[title^="F12 · Val 0"]');
  await expect(key).toBeVisible();
  await key.click();

  await page.getByRole('spinbutton', { name: 'Selected keyframe value' }).fill('25');
  await page.getByRole('combobox', { name: 'Keyframe easing' }).selectOption('bezier');
  await expect(page.locator('button[title^="F12 · Val 25 · bezier"]')).toBeVisible();

  // Drag the keyframe one frame to the right (18 CSS pixels per frame at the default timeline zoom).
  key = page.locator('button[title^="F12 · Val 25 · bezier"]');
  const bounds = await key.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + bounds!.width / 2 + 18, bounds!.y + bounds!.height / 2, { steps: 3 });
  await page.mouse.up();
  await expect(page.locator('button[title^="F13 · Val 25 · bezier"]')).toBeVisible();

  await page.getByTitle('Nudge selected keyframe(s) right (+1 frame)').click();
  await expect(page.locator('button[title^="F14 · Val 25 · bezier"]')).toBeVisible();

  await page.getByTitle('Duplicate selected keyframe(s) (Ctrl+D)').click();
  await expect(page.locator('button[title^="F16 · Val 25 · bezier"]')).toBeVisible();

  await page.getByTitle('Copy selected keyframe(s)').click();
  await page.getByRole('spinbutton', { name: 'Current frame' }).fill('25');
  await page.getByTitle(/^Paste 1 copied keyframe/).click();
  await expect(page.locator('button[title^="F25 · Val 25 · bezier"]')).toBeVisible();

  await page.getByTitle('Delete selected keyframe(s) (Delete)').click();
  await expect(page.locator('button[title^="F25 · Val 25 · bezier"]')).toHaveCount(0);

  await page.getByTitle('Insert keyframe at current frame').click();
  await expect(page.locator('button[title^="F25 · Val 0 · easeInOut"]')).toBeVisible();
});

test('cubic Bézier tangent handles are draggable and survive save/reload', async ({ page }) => {
  const projectName = 'T6 Bézier Handle Roundtrip';
  await createProject(page, projectName);
  await addBoneTrack(page);

  await page.getByRole('spinbutton', { name: 'Current frame' }).fill('12');
  await page.getByRole('button', { name: 'Add keyframe to T6 Test Track at frame 12' }).click();
  await page.getByRole('spinbutton', { name: 'Current frame' }).fill('24');
  await page.getByRole('button', { name: 'Add keyframe to T6 Test Track at frame 24' }).click();
  await expect.poll(async () => {
    const project = await readProject(page, projectName);
    return project?.tracks.find((item) => item.name === 'T6 Test Track')?.keyframes.map((item) => item.frame).sort((a, b) => a - b).join(',');
  }).toBe('1,12,24');

  const key = page.locator('button[title^="F12 · Val 0"]');
  await key.click();
  await expect(page.getByRole('button', { name: 'Handles', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Handles', exact: true }).click();
  await expect(page.getByText('Curve: T6 Test Track', { exact: false })).toBeVisible();
  const handles = page.locator('circle.cursor-grab');
  await expect(handles).toHaveCount(2);

  await expect.poll(async () => {
    const project = await readProject(page, projectName);
    const track = project?.tracks.find((item) => item.name === 'T6 Test Track');
    const selected = track?.keyframes.find((item) => item.frame === 12);
    return Boolean(selected?.handleIn && selected?.handleOut && selected.easing === 'bezier');
  }).toBe(true);

  const before = await readProject(page, projectName);
  const beforeKey = before?.tracks.find((item) => item.name === 'T6 Test Track')?.keyframes.find((item) => item.frame === 12);
  expect(beforeKey?.handleOut).toBeDefined();

  const handle = handles.nth(1);
  const handleBounds = await handle.boundingBox();
  expect(handleBounds).not.toBeNull();
  await page.mouse.move(handleBounds!.x + handleBounds!.width / 2, handleBounds!.y + handleBounds!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBounds!.x + handleBounds!.width / 2 + 12, handleBounds!.y + handleBounds!.height / 2 + 8, { steps: 4 });
  await page.mouse.up();

  await expect.poll(async () => {
    const project = await readProject(page, projectName);
    const selected = project?.tracks.find((item) => item.name === 'T6 Test Track')?.keyframes.find((item) => item.frame === 12);
    return selected?.handleOut?.dt;
  }).not.toBe(beforeKey?.handleOut?.dt);

  await saveProject(page);
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Project name' })).toHaveValue(projectName);

  const persisted = await readProject(page, projectName);
  const persistedKey = persisted?.tracks.find((item) => item.name === 'T6 Test Track')?.keyframes.find((item) => item.frame === 12);
  expect(persistedKey?.easing).toBe('bezier');
  expect(persistedKey?.handleIn).toBeDefined();
  expect(persistedKey?.handleOut).toBeDefined();
  expect(persistedKey?.handleOut?.dt).not.toBe(beforeKey?.handleOut?.dt);
});
