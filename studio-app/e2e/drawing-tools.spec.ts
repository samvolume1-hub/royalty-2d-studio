import { expect, test, type Page } from '@playwright/test';

type ShapeSnapshot = {
  type: string;
  points?: Array<Record<string, unknown>>;
  closed?: boolean;
  d?: string;
};

async function createProject(page: Page, name: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'file', exact: true }).click();
  await page.getByRole('button', { name: 'New Project', exact: true }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill(name);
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

test('line, rectangle, ellipse, and polygon tools create editable vector nodes', async ({ page }) => {
  const projectName = 'T5 Primitive Tools Acceptance';
  await createProject(page, projectName);

  const stage = page.locator('.checker-bg svg').first();
  await expect(stage).toBeVisible();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();

  const cases = [
    { title: 'Vector Line', type: 'line', points: 2, closed: false },
    { title: 'Vector Rectangle', type: 'rect', points: 4, closed: true },
    { title: 'Vector Ellipse', type: 'ellipse', points: 4, closed: true },
    { title: 'Vector Polygon', type: 'polygon', points: 6, closed: true },
  ];

  for (let index = 0; index < cases.length; index += 1) {
    const item = cases[index];
    const x = bounds!.x + Math.min(110 + index * 90, bounds!.width * (0.18 + index * 0.12));
    const y = bounds!.y + Math.min(100 + index * 55, bounds!.height * (0.2 + index * 0.1));
    await page.getByTitle(item.title).click();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 64, y + 48, { steps: 6 });
    await page.mouse.up();

    await page.locator('button[title^="Save to this device"], button[title^="Saved on this device"]').first().click();
    await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(index + 1);

    const shapes = await readProjectShapes(page, projectName);
    const created = shapes[index];
    expect(created.type).toBe(item.type);
    expect(created.points).toHaveLength(item.points);
    expect(created.closed).toBe(item.closed);
    expect(created.d).toMatch(/^M /);
  }
});
