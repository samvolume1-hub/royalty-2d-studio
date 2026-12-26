import { expect, test, type Page } from '@playwright/test';

type PointSnapshot = { x: number; y: number };
type ShapeSnapshot = {
  type: string;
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

test('node editing supports multi-select movement and safe point deletion', async ({ page }) => {
  const projectName = 'T5 Node Editing Acceptance';
  await createProject(page, projectName);

  const stage = page.locator('.checker-bg svg').first();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();

  await page.getByTitle('Vector Rectangle').click();
  await page.mouse.move(bounds!.x + 140, bounds!.y + 120);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + 260, bounds!.y + 210, { steps: 5 });
  await page.mouse.up();

  await page.getByTitle('Select Points / Nodes (A)').click();
  await expect(page.getByText(/4 pts/)).toBeVisible();

  const nodeMarkers = stage.locator('g.editor-only-overlay').last().locator('rect');
  await expect(nodeMarkers).toHaveCount(4);
  const firstBox = await nodeMarkers.nth(0).boundingBox();
  const secondBox = await nodeMarkers.nth(1).boundingBox();
  expect(firstBox).not.toBeNull();
  expect(secondBox).not.toBeNull();

  await saveProject(page);
  const before = await readProjectShapes(page, projectName);
  expect(before).toHaveLength(1);
  expect(before[0].points).toHaveLength(4);
  const firstBefore = before[0].points![0];
  const secondBefore = before[0].points![1];

  await nodeMarkers.nth(0).click();
  await nodeMarkers.nth(1).click({ modifiers: ['Shift'] });
  await expect(page.getByText(/4 pts \(2 sel\)/)).toBeVisible();

  const dragStartX = firstBox!.x + firstBox!.width / 2;
  const dragStartY = firstBox!.y + firstBox!.height / 2;
  await page.mouse.move(dragStartX, dragStartY);
  await page.mouse.down();
  await page.mouse.move(dragStartX + 24, dragStartY + 16, { steps: 4 });
  await page.mouse.up();

  await saveProject(page);
  const moved = await readProjectShapes(page, projectName);
  expect(moved[0].points).toHaveLength(4);
  expect(moved[0].points![0].x).toBeCloseTo(firstBefore.x + 24, 0);
  expect(moved[0].points![0].y).toBeCloseTo(firstBefore.y + 16, 0);
  expect(moved[0].points![1].x).toBeCloseTo(secondBefore.x + 24, 0);
  expect(moved[0].points![1].y).toBeCloseTo(secondBefore.y + 16, 0);

  const firstMarkerAfterMove = stage.locator('g.editor-only-overlay').last().locator('rect').first();
  await firstMarkerAfterMove.click({ modifiers: ['Control'] });
  await firstMarkerAfterMove.click();
  await expect(page.getByText(/4 pts \(1 sel\)/)).toBeVisible();
  await page.getByTitle('Delete selected point(s) (Delete / Backspace)').click();
  await expect(page.getByText(/3 pts/)).toBeVisible();

  await saveProject(page);
  const deleted = await readProjectShapes(page, projectName);
  expect(deleted[0].points).toHaveLength(3);
  expect(deleted[0].closed).toBe(true);
});
