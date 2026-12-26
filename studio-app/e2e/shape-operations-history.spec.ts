import { expect, test, type Page } from '@playwright/test';

type ShapeSnapshot = {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  groupId?: string;
  points?: Array<{ x: number; y: number }>;
};

async function createProject(page: Page, name: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'file', exact: true }).click();
  await page.getByRole('button', { name: 'New Project', exact: true }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill(name);
}

async function saveProject(page: Page): Promise<void> {
  await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').first().click();
}

async function readProjectShapes(page: Page, name: string): Promise<ShapeSnapshot[]> {
  return page.evaluate(async (projectName) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('Royalty2DStudioDB', 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Unable to open Studio database.'));
    });
    try {
      return await new Promise<ShapeSnapshot[]>((resolve, reject) => {
        const tx = db.transaction('projects', 'readonly');
        const request = tx.objectStore('projects').getAll();
        request.onsuccess = () => {
          const project = (request.result as Array<{ name: string; shapes?: ShapeSnapshot[] }>).find(
            (item) => item.name === projectName
          );
          resolve(project?.shapes || []);
        };
        request.onerror = () => reject(request.error || new Error('Unable to read saved vector shapes.'));
      });
    } finally {
      db.close();
    }
  }, name);
}

async function drawRectangle(page: Page, x: number, y: number): Promise<void> {
  await page.getByTitle('Vector Rectangle').click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 60, { steps: 5 });
  await page.mouse.up();
}

test('shape operations duplicate, group, ungroup, align, and reorder editable vectors', async ({ page }) => {
  const projectName = 'T5 Shape Operations Acceptance';
  await createProject(page, projectName);
  const stage = page.locator('.checker-bg svg').first();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();

  await drawRectangle(page, bounds!.x + 100, bounds!.y + 120);
  await drawRectangle(page, bounds!.x + 260, bounds!.y + 120);
  await drawRectangle(page, bounds!.x + 420, bounds!.y + 120);
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(3);

  const original = await readProjectShapes(page, projectName);
  const firstId = original[0].id;
  await page.getByTitle('Select (V)').click();
  await page.mouse.click(bounds!.x + 130, bounds!.y + 150);
  await expect(page.getByText(/1 sel/)).toBeVisible();

  await page.getByTitle('Bring Forward').click();
  await saveProject(page);
  let shapes = await readProjectShapes(page, projectName);
  expect(shapes.map((shape) => shape.id)).toEqual([original[1].id, original[2].id, firstId]);

  await page.getByTitle('Send Backward').click();
  await saveProject(page);
  shapes = await readProjectShapes(page, projectName);
  expect(shapes.map((shape) => shape.id)).toEqual([firstId, original[1].id, original[2].id]);

  await page.getByTitle('Select All (Ctrl+A)').click();
  await expect(page.getByText(/3 sel/)).toBeVisible();

  await page.getByRole('button', { name: 'Invert', exact: true }).click();
  await expect(page.getByText(/0 sel/)).toBeVisible();
  await page.getByTitle('Select All (Ctrl+A)').click();
  await expect(page.getByText(/3 sel/)).toBeVisible();

  await page.getByTitle('Deselect All (Esc)').click();
  await expect(page.getByText(/0 sel/)).toBeVisible();
  await page.getByTitle('Select All (Ctrl+A)').click();
  await expect(page.getByText(/3 sel/)).toBeVisible();

  await page.getByRole('button', { name: 'Group', exact: true }).click();
  await saveProject(page);
  shapes = await readProjectShapes(page, projectName);
  const groupIds = [...new Set(shapes.map((shape) => shape.groupId).filter(Boolean))];
  expect(groupIds).toHaveLength(1);
  expect(shapes.every((shape) => shape.groupId === groupIds[0])).toBe(true);

  await page.getByRole('button', { name: 'Ungroup', exact: true }).click();
  await saveProject(page);
  shapes = await readProjectShapes(page, projectName);
  expect(shapes.every((shape) => !shape.groupId)).toBe(true);

  await page.getByTitle('Align left').click();
  await saveProject(page);
  shapes = await readProjectShapes(page, projectName);
  expect(new Set(shapes.map((shape) => shape.x)).size).toBe(1);

  await page.getByTitle('Duplicate Selected (Ctrl+D)').click();
  await saveProject(page);
  shapes = await readProjectShapes(page, projectName);
  expect(shapes).toHaveLength(6);
  const copies = shapes.slice(3);
  expect(copies.every((shape) => shape.name.endsWith('Copy'))).toBe(true);
  expect(new Set(shapes.map((shape) => shape.id)).size).toBe(6);
  expect(copies.every((shape) => shape.points?.length === 4)).toBe(true);
});

test('Undo and Redo safely restore duplicate and delete operations', async ({ page }) => {
  const projectName = 'T5 Undo Redo Acceptance';
  await createProject(page, projectName);
  const stage = page.locator('.checker-bg svg').first();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();

  await drawRectangle(page, bounds!.x + 180, bounds!.y + 140);
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(1);

  await page.getByTitle('Select (V)').click();
  await page.mouse.click(bounds!.x + 210, bounds!.y + 170);
  await expect(page.getByText(/1 sel/)).toBeVisible();

  await page.getByTitle('Duplicate Selected (Ctrl+D)').click();
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(2);

  await page.keyboard.press('Control+z');
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(1);

  await page.keyboard.press('Control+Shift+z');
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(2);

  await page.getByTitle('Delete Selected (cascades keyframes)').click();
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(1);

  await page.keyboard.press('Control+z');
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(2);

  await page.keyboard.press('Control+Shift+z');
  await saveProject(page);
  const finalShapes = await readProjectShapes(page, projectName);
  expect(finalShapes).toHaveLength(1);
  expect(finalShapes[0].points).toHaveLength(4);
});
