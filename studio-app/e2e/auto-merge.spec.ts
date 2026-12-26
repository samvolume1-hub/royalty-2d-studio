import { expect, test, type Page } from '@playwright/test';

type PointSnapshot = { x: number; y: number };
type ShapeSnapshot = {
  points?: PointSnapshot[];
  closed?: boolean;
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

async function setRangeValue(locator: ReturnType<Page['locator']>, value: number): Promise<void> {
  await locator.evaluate((element, nextValue) => {
    const input = element as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, String(nextValue));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function dragNodeNear(
  page: Page,
  nodeMarkers: ReturnType<Page['locator']>,
  movingIndex: number,
  targetIndex: number,
  distance: number
): Promise<void> {
  const movingBox = await nodeMarkers.nth(movingIndex).boundingBox();
  const targetBox = await nodeMarkers.nth(targetIndex).boundingBox();
  expect(movingBox).not.toBeNull();
  expect(targetBox).not.toBeNull();

  const movingX = movingBox!.x + movingBox!.width / 2;
  const movingY = movingBox!.y + movingBox!.height / 2;
  const targetX = targetBox!.x + targetBox!.width / 2;
  const targetY = targetBox!.y + targetBox!.height / 2;
  const dx = movingX - targetX;
  const dy = movingY - targetY;
  const length = Math.hypot(dx, dy);
  expect(length).toBeGreaterThan(distance);

  const endX = targetX + (dx / length) * distance;
  const endY = targetY + (dy / length) * distance;
  await page.mouse.move(movingX, movingY);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 5 });
  await page.mouse.up();
}

test('Auto-Merge respects its enabled state and the configured merge threshold', async ({ page }) => {
  const projectName = 'T5 Auto-Merge Acceptance';
  await createProject(page, projectName);

  const stage = page.locator('.checker-bg svg').first();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();

  await page.getByTitle('Vector Rectangle').click();
  await page.mouse.move(bounds!.x + 140, bounds!.y + 120);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + 280, bounds!.y + 220, { steps: 5 });
  await page.mouse.up();

  await page.getByTitle('Select Points / Nodes (A)').click();
  await expect(page.getByText(/4 pts/)).toBeVisible();

  const nodeMarkers = stage.locator('.editor-only-overlay rect');
  await expect.poll(async () => nodeMarkers.count()).toBeGreaterThanOrEqual(4);
  const autoMerge = page.getByLabel('Auto-Merge');
  const threshold = page.locator('input[type="range"][title="Merge distance threshold (px)"]');

  // Auto-Merge OFF: even a close pair must remain separate.
  await autoMerge.uncheck();
  await dragNodeNear(page, nodeMarkers, 0, 1, 20);
  await expect(page.getByText(/4 pts/)).toBeVisible();
  await saveProject(page);
  expect((await readProjectShapes(page, projectName))[0].points).toHaveLength(4);

  // Auto-Merge ON with a 6px threshold: a 20px gap must not merge.
  await autoMerge.check();
  await setRangeValue(threshold, 6);
  await expect(threshold).toHaveValue('6');
  await dragNodeNear(page, nodeMarkers, 2, 3, 20);
  await expect(page.getByText(/4 pts/)).toBeVisible();
  await saveProject(page);
  expect((await readProjectShapes(page, projectName))[0].points).toHaveLength(4);

  // Raising the threshold to 36px and moving the same pair within 18px must merge.
  await setRangeValue(threshold, 36);
  await expect(threshold).toHaveValue('36');
  await dragNodeNear(page, nodeMarkers, 2, 3, 18);
  await expect(page.getByText(/3 pts/)).toBeVisible();

  await saveProject(page);
  const shapes = await readProjectShapes(page, projectName);
  expect(shapes).toHaveLength(1);
  expect(shapes[0].points).toHaveLength(3);
  expect(shapes[0].closed).toBe(true);
});
