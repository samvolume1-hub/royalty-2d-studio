import { expect, test, type Page } from '@playwright/test';

function expectStageCoordinate(actual: number, expected: number): void {
  // Pointer events are quantized to screen pixels; at 91% zoom one pixel is just over one stage unit.
  expect(Math.abs(actual - expected)).toBeLessThan(1.5);
}

type ShapeSnapshot = {
  x: number;
  y: number;
  width: number;
  height: number;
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

function expectCoordinate(actual: number, expected: number): void {
  // Allow small subpixel rounding differences from browser zoom and viewport scaling.
  expect(Math.abs(actual - expected)).toBeLessThan(1.5);
}

async function drawRectAtRatios(
  page: Page,
  stage: ReturnType<Page['locator']>,
  startXRatio: number,
  startYRatio: number,
  endXRatio: number,
  endYRatio: number
): Promise<void> {
  // Selecting a drawing tool opens its contextual strip and can resize/reposition the stage.
  // Measure only after that layout change so pointer ratios use the live SVG bounds.
  await page.getByTitle('Vector Rectangle').click();
  const bounds = await stage.boundingBox();
  expect(bounds).not.toBeNull();
  const startX = bounds!.x + bounds!.width * startXRatio;
  const startY = bounds!.y + bounds!.height * startYRatio;
  const endX = bounds!.x + bounds!.width * endXRatio;
  const endY = bounds!.y + bounds!.height * endYRatio;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(endX, endY, { steps: 5 });
  await page.mouse.up();
}

test('viewport pointer mapping stays accurate across zoom and viewport sizes', async ({ page }) => {
  const projectName = 'T5 Viewport Coordinate Accuracy';
  await page.setViewportSize({ width: 1440, height: 900 });
  await createProject(page, projectName);
  const stage = page.locator('.checker-bg svg').first();

  await page.mouse.move(720, 450);
  await page.mouse.wheel(0, -100);
  await expect(page.getByText('110%', { exact: true })).toBeVisible();

  await drawRectAtRatios(page, stage, 0.35, 0.30, 0.60, 0.65);
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(1);

  let shapes = await readProjectShapes(page, projectName);
  expectCoordinate(shapes[0].x, -144);
  expectCoordinate(shapes[0].y, -120);
  expectCoordinate(shapes[0].width, 240);
  expectCoordinate(shapes[0].height, 210);

  await page.setViewportSize({ width: 1024, height: 768 });
  await page.mouse.move(512, 384);
  await page.mouse.wheel(0, 100);
  await page.mouse.wheel(0, 100);
  await expect(page.getByText('91%', { exact: true })).toBeVisible();

  await drawRectAtRatios(page, stage, 0.35, 0.30, 0.65, 0.70);
  await saveProject(page);
  await expect.poll(async () => (await readProjectShapes(page, projectName)).length).toBe(2);

  shapes = await readProjectShapes(page, projectName);
  expectCoordinate(shapes[1].x, -144);
  expectCoordinate(shapes[1].y, -120);
  expectCoordinate(shapes[1].width, 288);
  expectCoordinate(shapes[1].height, 240);
});
